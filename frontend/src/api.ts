import type { Brief } from './brief.generated'
import { isLanguage, type OutputPreference } from './languages'

const messages: Record<string, string> = {
  invalid_request: 'Enter a client request using 1 to 12,000 characters.',
  model_not_configured: 'Analysis is unavailable until Gemini is configured on the server.',
  model_credentials: 'The server could not authenticate with Gemini.',
  model_quota: 'Gemini reached its rate or quota limit. Try again later.',
  model_timeout: 'Gemini took too long to respond. Try again.',
  invalid_model_output: 'Gemini returned an invalid analysis. Try again.',
  model_request_rejected: 'Gemini rejected the analysis request. Check the server model configuration.',
  model_region_unavailable: 'Gemini rejected requests from the backend hosting region.',
  model_unavailable: 'Gemini is temporarily unavailable. Try again.',
  model_connection_failed: 'The backend could not connect to Gemini. Check the server connection and retry.',
  request_too_large: 'This request exceeds the server size limit. Shorten the client request and retry.',
  request_rate_limited: 'Too many requests. Wait a minute, then try again.',
  request_busy: 'Analysis is busy. Wait a moment, then try again.',
  request_upload_timeout: 'The request upload timed out. Try again.',
  analysis_unverified: 'This analysis could not be verified. Run Analyze request again before comparing workflows.',
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasTextFields(value: unknown, ...keys: string[]): value is Record<string, unknown> {
  return isRecord(value) && keys.every((key) => typeof value[key] === 'string')
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

export function isBrief(value: unknown): value is Brief {
  return hasTextFields(value, 'original_request') &&
    (value.output_language === undefined || isLanguage(value.output_language)) &&
    (value.source_language === undefined || isLanguage(value.source_language)) &&
    (value.analysis_token == null || typeof value.analysis_token === 'string') &&
    Array.isArray(value.requirements) && value.requirements.every((item: unknown) =>
      hasTextFields(item, 'id', 'description', 'status') &&
      ['Confirmed', 'Unclear', 'Missing'].includes(String(item.status)) &&
      (!item.review_candidate || typeof item.review_candidate === 'string') &&
      (!item.review_reason || typeof item.review_reason === 'string') &&
      (!item.kind || typeof item.kind === 'string') &&
      Array.isArray(item.evidence) && item.evidence.every((evidence: unknown) => hasTextFields(evidence, 'quote'))
    ) &&
    Array.isArray(value.deliverables) && value.deliverables.every((item: unknown) =>
      hasTextFields(item, 'id', 'description') && isStringArray(item.requirement_ids) &&
      typeof item.completed === 'boolean'
    ) &&
    Array.isArray(value.decisions) && value.decisions.every((item: unknown) =>
      hasTextFields(item, 'id', 'description') && isStringArray(item.requirement_ids) &&
      (item.resolution === null || typeof item.resolution === 'string') && typeof item.weight === 'number'
    ) &&
    Array.isArray(value.questions) && value.questions.every((item: unknown) =>
      hasTextFields(item, 'id', 'prompt') && isStringArray(item.decision_ids) &&
      (item.source_prompt == null || typeof item.source_prompt === 'string') &&
      (item.conditional_decision_ids == null || isStringArray(item.conditional_decision_ids))
    ) && Array.isArray(value.interpretations)
}

export async function postProjectJson(path: '/api/analyze' | '/api/scope-twin' | '/api/translate', payload: object, signal: AbortSignal): Promise<unknown> {
  let response: Response
  try {
    response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    })
  } catch {
    if (signal.reason instanceof DOMException && signal.reason.name === 'TimeoutError') {
      throw new Error('The request timed out. If the backend was starting, wait for API connected, then retry.')
    }
    throw new Error('Could not reach the analysis API. Check that the backend is running and try again.')
  }

  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = isRecord(body) && isRecord(body.detail) ? body.detail : null
    const code = detail && typeof detail.code === 'string' ? detail.code : ''
    if (path === '/api/scope-twin' && code === 'invalid_model_output') {
      throw new Error('Gemini’s comparison did not pass the workflow or evidence checks. Retry the comparison.')
    }
    if (!code && [502, 503, 504].includes(response.status)) {
      throw new Error('The backend is starting or could not respond in time. Wait for API connected, then retry.')
    }
    throw new Error(Object.hasOwn(messages, code) ? messages[code] : 'The analysis API returned an error. Try again.')
  }
  return body
}

export async function translateText(text: string, language: OutputPreference, signal: AbortSignal): Promise<string> {
  const body = await postProjectJson('/api/translate', { text, target_language: language }, signal)
  if (!isRecord(body) || typeof body.text !== 'string' || !body.text.trim()) {
    throw new Error('The translation API returned an unexpected response. Try again.')
  }
  return body.text
}

export async function requestAnalysis(original_request: string, signal: AbortSignal, language: OutputPreference = 'en'): Promise<Brief> {
  const body = await postProjectJson('/api/analyze', {
    original_request, ...(language === 'en' ? {} : { output_language: language }),
  }, signal)
  if (!isBrief(body) || body.original_request !== original_request ||
      (language === 'auto' ? !body.output_language : (body.output_language ?? 'en') !== language)) {
    throw new Error('The analysis API returned an unexpected response. Try again.')
  }
  return body
}
