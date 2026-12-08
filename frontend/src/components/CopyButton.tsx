import { useEffect, useRef, useState } from 'react'

export function CopyButton({ label, text, disabled, primary }: {
  label: string; text: string; disabled?: boolean; primary?: boolean
}) {
  const [result, setResult] = useState<{ text: string; status: 'copied' | 'error' } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const status = result?.text === text ? result.status : 'idle'

  useEffect(() => () => window.clearTimeout(timer.current), [])

  async function copy() {
    window.clearTimeout(timer.current)
    try {
      await navigator.clipboard.writeText(text)
      setResult({ text, status: 'copied' })
    } catch {
      setResult({ text, status: 'error' })
    }
    timer.current = window.setTimeout(() => setResult(null), 2600)
  }

  return (
    <div className="copy-control">
      <button
        className={`button ${primary ? 'primary' : 'secondary'}`}
        type="button"
        onClick={() => void copy()}
        disabled={disabled}
      >
        <span className="copy-icon" data-status={status} aria-hidden="true">{status === 'copied' ? '✓' : '⧉'}</span>
        {label}
      </button>
      <span className="copy-feedback" role="status" data-status={status}>
        {status === 'copied' ? 'Copied to clipboard.' : status === 'error' ? 'Clipboard unavailable — select and copy manually.' : ''}
      </span>
    </div>
  )
}
