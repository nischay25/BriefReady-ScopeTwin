import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { requestAnalysis, translateText } from './api'
import { Results } from './components/Results'
import { ScopeTwin } from './components/ScopeTwin'
import { ScopeIllustration } from './components/ScopeIllustration'
import { LanguageSettings } from './language-settings'
import { useLanguage } from './language-context'
import type { OutputPreference } from './languages'
import { effectiveScope } from './effective-scope'
import { saveScopeVersion } from './scope-versions'
import { recordedDecisions } from './scope'
import { useSlowOperation } from './use-slow-operation'
import { Textarea } from './components/ui/textarea'
import { workspaceLinks, type WorkspaceSection } from './workspace-navigation'
import {
  clarificationSnapshot, confirmedDeliverables, emptyWorkspace, exampleRequest, generateDraft, loadWorkspace,
  REQUEST_LIMIT, storeWorkspace, synchronizeBrief,
} from './workspace'

const formatter = new Intl.NumberFormat('en-US')

const intakePoints = [
  { title: 'Review the evidence', detail: 'See what the request confirms and what still needs a decision.' },
  { title: 'Compare interpretations', detail: 'See how an open decision changes the workflow and technical scope.' },
  { title: 'Agree on the brief', detail: 'Record the client’s answers and update the scope.' },
]

function currentView(): WorkspaceSection | 'request' | null {
  const hash = window.location.hash.slice(1)
  if (hash === 'request') return hash
  if (hash === 'deliverables-title') return 'overview'
  return workspaceLinks.find(([id]) => id === hash)?.[0] ?? null
}

function ApiStatus() {
  const { t } = useLanguage()
  const [status, setStatus] = useState('Checking API')
  const slow = useSlowOperation(status === 'Checking API')

  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(65_000)])
    fetch('/api/health', { signal })
      .then(async (response) => response.ok && (await response.json())?.status === 'ok')
      .then((healthy) => { if (!controller.signal.aborted) setStatus(healthy ? 'API connected' : 'API unavailable') })
      .catch(() => { if (!controller.signal.aborted) setStatus('API unavailable') })
    return () => controller.abort()
  }, [])

  return <span role="status" className="connection" data-connected={status === 'API connected'}>
    {slow ? t('Backend may be starting…') : t(status)}
  </span>
}

function AnalysisSkeleton({ onCancel }: { onCancel: () => void }) {
  const { t } = useLanguage()
  const slow = useSlowOperation(true)
  return (
    <div className="analysis-loading">
      <div className="loading-head" role="status" aria-live="polite">
        <span className="spinner" aria-hidden="true" />
        <div>
          <p className="loading-title">{t('Extracting requirements and checking evidence…')}</p>
          <p className="muted loading-note">
            {t('Gemini reads the request, then verifies every quotation against the source. Results appear only after both steps finish.')}
          </p>
          {slow && <p className="muted loading-note">{t('The backend may be starting, or Gemini may be taking longer than usual. Your request and saved work are still here.')}</p>}
        </div>
      </div>
      <button className="button secondary" type="button" onClick={onCancel}>{t('Cancel analysis')}</button>
      <div className="skeleton-workspace" aria-hidden="true">
        <div className="skeleton-card">
          <span className="skeleton sk-line sk-w30" />
          <span className="skeleton sk-line sk-w80" />
          <span className="skeleton sk-line sk-w60" />
          <span className="skeleton sk-block" />
        </div>
        <div className="skeleton-card">
          <span className="skeleton sk-line sk-w40" />
          <span className="skeleton sk-card" />
          <span className="skeleton sk-card" />
          <span className="skeleton sk-card" />
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const { t, output } = useLanguage()
  const [workspace, setWorkspace] = useState(loadWorkspace)
  const [view, setView] = useState(currentView)
  const [analysisRevision, setAnalysisRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [invalid, setInvalid] = useState(false)
  const [storageBlocked, setStorageBlocked] = useState(false)
  const [notice, setNotice] = useState('')
  const [translating, setTranslating] = useState(false)
  const controllerRef = useRef<AbortController | null>(null)
  const requestRef = useRef<HTMLTextAreaElement>(null)
  const previousOutput = useRef(output)
  const syncedSavedBrief = useRef(false)

  const { request, analysis, draft, checkedIds } = workspace
  const effective = useMemo(() => analysis ? effectiveScope(analysis, workspace.scope) : null, [analysis, workspace.scope])
  const section = analysis && view !== 'request' ? (view ?? 'overview') : null
  const characters = Array.from(request).length
  const tooLong = characters > REQUEST_LIMIT
  const validation = tooLong ? t('The request exceeds 12,000 characters.') : invalid ? t('Enter a client request to analyze.') : ''

  useEffect(() => {
    let blocked = false
    try {
      storeWorkspace(workspace)
    } catch {
      blocked = true
    }
    let active = true
    queueMicrotask(() => { if (active) setStorageBlocked(blocked) })
    return () => { active = false }
  }, [workspace])

  useEffect(() => () => controllerRef.current?.abort(), [])

  useEffect(() => {
    function handleHash() { setView(currentView()) }
    window.addEventListener('hashchange', handleHash)
    return () => window.removeEventListener('hashchange', handleHash)
  }, [])

  useEffect(() => {
    const heading = document.getElementById(section ?? 'request')
    heading?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [section])

  function openOverview() {
    window.location.hash = 'overview'
    setView('overview')
  }

  function changeRequest(value: string) {
    setWorkspace((current) => ({ ...current, request: value }))
    setError('')
    setInvalid(false)
    setNotice('')
  }

  async function runAnalysis(source: string, language: OutputPreference, translateFirst = false): Promise<boolean> {
    const controller = new AbortController()
    controllerRef.current = controller
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (translateFirst) {
        setTranslating(true)
        source = await translateText(source, language, AbortSignal.any([controller.signal, AbortSignal.timeout(45_000)]))
        if (controller.signal.aborted) return false
        setTranslating(false)
        setWorkspace((current) => ({ ...current, request: source }))
      }
      const result = await requestAnalysis(source, AbortSignal.any([controller.signal, AbortSignal.timeout(65_000)]), language)
      if (controller.signal.aborted) return false
      const savedAt = new Date().toISOString()
      setWorkspace((current) => {
        const history = current.scopeVersions?.length ? saveScopeVersion(current.scopeVersions, result, undefined, savedAt) : undefined
        return {
          request: source, analysis: result, draft: generateDraft(result),
          checkedIds: confirmedDeliverables(result).filter((item) => item.completed).map(({ id }) => id),
          scopeVersions: history?.versions, scopeCurrentVersion: history?.version, scopeVersionNotice: history?.message,
        }
      })
      setAnalysisRevision((revision) => revision + 1)
      openOverview()
      return true
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(failure instanceof Error ? failure.message : t('Analysis failed. Try again.'))
      }
      return false
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null
        setBusy(false)
        setTranslating(false)
      }
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (controllerRef.current) return
    if (tooLong || !request.trim()) {
      setInvalid(true)
      requestRef.current?.focus()
      return
    }
    if ((analysis && output !== (analysis.output_language ?? 'en')) ||
        (draft && (!analysis || draft !== generateDraft(analysis))) || recordedDecisions(workspace.scope).length) {
      if (!window.confirm(t('A new analysis will replace the working brief and recorded decisions. Saved scope versions stay available. Continue?'))) return
    }
    await runAnalysis(request, output, output !== 'en')
  }

  async function switchLanguage(language: OutputPreference) {
    controllerRef.current?.abort()
    controllerRef.current = null
    setBusy(false)
    let source = request
    if (source.trim()) {
      const controller = new AbortController()
      controllerRef.current = controller
      setTranslating(true)
      setError('')
      try {
        source = await translateText(source, language, AbortSignal.any([controller.signal, AbortSignal.timeout(45_000)]))
        if (controller.signal.aborted) return
        setWorkspace((current) => ({ ...current, request: source }))
      } catch (failure) {
        if (controller.signal.aborted) return
        setError(failure instanceof Error ? failure.message : t('The request could not be translated.'))
      } finally {
        if (controllerRef.current === controller) {
          controllerRef.current = null
          setTranslating(false)
        }
      }
    }
    if (analysis && source.trim()) {
      if (await runAnalysis(source, language)) setNotice(t('The request and the analysis were updated.'))
    }
  }

  useEffect(() => {
    if (previousOutput.current === output) return
    previousOutput.current = output
    void switchLanguage(output)
    // The switch runs once per language change, with the request and brief at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [output])

  useEffect(() => {
    if (syncedSavedBrief.current || !analysis?.output_language || analysis.output_language === output) return
    const timer = window.setTimeout(() => {
      if (syncedSavedBrief.current) return
      syncedSavedBrief.current = true
      void switchLanguage(output)
    }, 0)
    return () => window.clearTimeout(timer)
    // Run once for a saved brief that does not match the saved language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function cancelAnalysis() {
    controllerRef.current?.abort()
    controllerRef.current = null
    setBusy(false)
    setNotice(t('Stopped waiting for analysis. Your request and saved work are unchanged.'))
  }

  function clearSession() {
    if (!window.confirm(t('Clear the request, analysis, checklist, draft, and saved scope versions from this tab?'))) return
    controllerRef.current?.abort()
    controllerRef.current = null
    setWorkspace(emptyWorkspace())
    setBusy(false)
    setError('')
    setInvalid(false)
    setNotice(t('Session cleared.'))
    window.location.hash = 'request'
    setView('request')
  }

  function toggle(id: string, checked: boolean) {
    setWorkspace((current) => ({
      ...current,
      checkedIds: checked ? [...new Set([...current.checkedIds, id])] : current.checkedIds.filter((entry) => entry !== id),
    }))
  }

  return (
    <>
      <a className="skip-link" href={`#${section ?? 'request'}`}>{t('Skip to main content')}</a>
      <div className="scroll-progress" aria-hidden="true" />
      <header className="site-header">
        <div className={`shell ${section ? 'product-shell' : 'intake-shell'} header-inner`}>
          <a className="wordmark" href="#request">
            <img className="brand-mark" src="/briefready.svg" alt="" width="28" height="28" />
            <span className="wordmark-name">BriefReady</span>
            <span className="wordmark-sub" aria-hidden="true">ScopeTwin</span>
          </a>
          <div className="header-actions">
            <LanguageSettings />
            {analysis && (section
              ? <a className="header-link" href="#request">{t('Edit request')}</a>
              : <a className="header-link" href="#overview">{t('Back to workspace')}</a>)}
            <button className="text-button" type="button" onClick={clearSession}
              disabled={!request && !analysis && !draft && !workspace.storageReadFailed && !workspace.scopeVersions?.length}>
              {t('Clear session')}
            </button>
          </div>
        </div>
      </header>

      <main className={section ? 'shell product-shell' : 'shell intake-shell'}>
        {(translating || (busy && section)) && (
          <p className="notice" role="status">
            {t(translating ? 'Translating the request…' : 'Updating the analysis to the selected language…')}
          </p>
        )}
        {notice && section && <p className="notice" role="status">{notice}</p>}
        <div hidden={Boolean(section)} className="intake">
          <div className="intro">
            <div className="intro-copy">
            <h1 id="request" tabIndex={-1}>{t('Clarify the scope before you build.')}</h1>
            <p className="intro-description">
              {t('Find ambiguous requirements, compare what they could mean, and agree with your client on what to build.')}
            </p>
            </div>
            <ScopeIllustration />
          </div>

          <form className="card request-panel" aria-busy={busy} onSubmit={(event) => void submit(event)}>
                <div className="field-bar">
                  <label className="field-label" htmlFor="client-request">{t('Client request')}</label>
                  <button className="button secondary small" type="button" disabled={busy} onClick={() => {
                    changeRequest(exampleRequest)
                    requestRef.current?.focus()
                  }}>{t('Use example')}</button>
                </div>
                <Textarea
                  id="client-request"
                  ref={requestRef}
                  className="request-input"
                  aria-describedby={`counter privacy${validation ? ' request-validation' : ''}`}
                  aria-invalid={Boolean(validation)}
                  placeholder={t("Paste the client's request here…")}
                  value={request}
                  readOnly={busy}
                  onChange={(event) => changeRequest(event.target.value)}
                  onPaste={(event) => {
                    const input = event.currentTarget
                    if (busy || input.selectionStart !== 0 || input.selectionEnd !== input.value.length) return
                    const pasted = event.clipboardData?.getData('text/plain')
                    if (!pasted) return
                    event.preventDefault()
                    changeRequest(pasted)
                  }}
                />
                <div className="input-meta">
                  <p className="validation" id="request-validation" role="alert">{validation}</p>
                  <p className={tooLong ? 'counter validation' : 'counter muted'} id="counter">
                    {t('{n} / {m} characters', { n: formatter.format(characters), m: formatter.format(REQUEST_LIMIT) })}
                  </p>
                </div>
                <div className="form-footer">
                  <p id="privacy" className="muted privacy-note">
                    {t('Avoid pasting confidential information. Requests are sent to Gemini for analysis.')}
                  </p>
                  <button className="button primary" type="submit" disabled={busy || tooLong}>
                    {busy && <span className="spinner light" aria-hidden="true" />}
                    {t(translating ? 'Translating the request…' : busy ? 'Analyzing…' : error ? 'Retry analysis' : 'Analyze request')}
                    {!busy && <span aria-hidden="true">→</span>}
                  </button>
                </div>
                {error && (
                  <div className="error-notice" role="alert">
                    <strong>{t('Analysis did not complete')}</strong>
                    <p>{t(error)}</p>
                    <p className="muted">{t('Your request text is kept. Adjust it or retry the analysis.')}</p>
                  </div>
                )}
                {busy && <AnalysisSkeleton onCancel={cancelAnalysis} />}
          </form>
          {notice && <p className="notice" role="status">{notice}</p>}

          <section className="intake-notes" data-running={busy} aria-labelledby="intake-workflow">
            <h2 id="intake-workflow">{t('From request to brief')}</h2>
            <ol>
              {intakePoints.map((point, index) => (
                <li key={point.title}>
                  <span className="intake-num" aria-hidden="true">{index + 1}</span>
                  <div>
                    <p className="intake-title">{t(point.title)}</p>
                    <p className="muted">{t(point.detail)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {workspace.storageReadFailed && <p className="notice" role="alert">{t('This tab’s saved session could not be read. It is kept until a new analysis succeeds or you clear the session. Keep this tab open while editing.')}</p>}
          {!analysis && draft && <label className="field-label">{t('Recovered draft · copy your edits before running a new analysis')}
            <Textarea value={draft} readOnly />
          </label>}
        </div>

        {storageBlocked && <p className="notice shell" role="alert">{t('The latest changes could not be saved in this tab. Keep it open and copy important edits before refreshing.')}</p>}
        {analysis && effective && (
          <div hidden={!section} className="product-view">
            <Results
              key={analysisRevision}
              section={section ?? 'overview'}
              brief={analysis}
              draft={draft}
              effective={effective}
              generatedDraft={(workspace.generatedBase ?? generateDraft(analysis)) +
                (workspace.syncedSection ? `\n\n${workspace.syncedSection}` : '')}
              checkedIds={checkedIds}
              draftBusy={busy}
              scopeVersions={workspace.scopeVersions ?? []}
              scopeCurrentVersion={workspace.scopeCurrentVersion}
              scopeVersionNotice={workspace.scopeVersionNotice}
              storageBlocked={storageBlocked}
              onSaveScope={() => {
                const savedAt = new Date().toISOString()
                setWorkspace((current) => {
                  if (!current.analysis) return current
                  const saved = saveScopeVersion(current.scopeVersions ?? [], current.analysis, current.scope, savedAt)
                  return { ...current, scopeVersions: saved.versions, scopeCurrentVersion: saved.version, scopeVersionNotice: saved.message }
                })
              }}
              mergeRequired={!!workspace.mergeRequired}
              reviewScope={workspace.mergeRequired ? clarificationSnapshot(analysis, workspace.decisionWeights, workspace.scope) : undefined}
              onSync={(reviewed) => setWorkspace((current) => current.analysis
                ? synchronizeBrief(current, clarificationSnapshot(current.analysis, current.decisionWeights, current.scope), { reviewed })
                : current)}
              onReset={() => setWorkspace((current) => {
                if (!current.analysis) return current
                const base = generateDraft(current.analysis, current.scope, current.decisionWeights)
                const snapshot = current.scope?.records?.length || current.scope?.clarification
                  ? clarificationSnapshot(current.analysis, current.decisionWeights, current.scope) : undefined
                return { ...current, generatedBase: base, syncedSection: snapshot, mergeRequired: undefined,
                  draft: snapshot ? `${base}\n\n${snapshot}` : base }
              })}
              scope={workspace.scope}
              weights={workspace.decisionWeights ?? {}}
              onWeight={(id, weight) => setWorkspace((current) => {
                const next = { ...current.decisionWeights }
                if (weight !== null) return { ...current, decisionWeights: { ...next, [id]: weight } }
                delete next[id]
                return { ...current, decisionWeights: next }
              })}
              requestChanged={request !== analysis.original_request}
              onToggle={toggle}
              onEdit={(value) => setWorkspace((current) => ({ ...current, draft: value }))}
              scopeTwin={<ScopeTwin brief={analysis} state={workspace.scope} weights={workspace.decisionWeights ?? {}}
                onChange={(update, scopeChanged) => setWorkspace((current) => {
                  if (current.analysis !== analysis) return current
                  const scope = update(current.scope)
                  if (!scopeChanged) return { ...current, scope }
                  const { approved } = effectiveScope(analysis, scope)
                  const activeIds = new Set(approved.map(({ id }) => id))
                  const checkedIds = current.checkedIds.filter((id) => !id.startsWith('client-deliverable:') || activeIds.has(id))
                  return synchronizeBrief({ ...current, scope, checkedIds },
                    clarificationSnapshot(analysis, current.decisionWeights, scope),
                    { scopeChanged: true, previousScope: current.scope })
                })}
              />}
            />
          </div>
        )}
      </main>

      <footer className={`shell ${section ? 'product-shell' : 'intake-shell'} site-footer`}>
        <p>BriefReady + ScopeTwin</p>
        <p className="footer-note">{t('Evidence-first briefs for client requests.')}</p>
        <ApiStatus />
      </footer>
    </>
  )
}
