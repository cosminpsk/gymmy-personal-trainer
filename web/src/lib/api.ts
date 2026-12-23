import type {
  BodyInput, BodyMetric, Catalog, Progress, SessionDetail, SessionPayload, SessionSaved, SessionSummary, Settings, SettingsPatch, Today,
} from './types'

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

const TIMEOUT_MS = 8000

export async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(url, {
      method,
      signal: ctl.signal,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (e) {
    const aborted = e instanceof DOMException && e.name === 'AbortError'
    throw new ApiError(0, aborted ? 'The request timed out. Check your connection.' : "Can't reach Gymmy. Check your connection.")
  } finally {
    clearTimeout(timer)
  }
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Request failed (${res.status})`)
  return data as T
}

export const getToday = () => request<Today>('GET', '/api/today')
export const setup = (body: { strength_days: number[]; units: 'kg' | 'lb'; weight?: number }) =>
  request<Settings>('POST', '/api/setup', body)
export const getCatalog = () => request<Catalog>('GET', '/api/catalog')
export const postSession = (p: SessionPayload) => request<SessionSaved>('POST', '/api/sessions', p)
export const listSessions = (beforeId?: number) =>
  request<{ sessions: SessionSummary[] }>('GET', '/api/sessions' + (beforeId ? `?before_id=${beforeId}` : ''))
export const getSession = (id: number) => request<SessionDetail>('GET', `/api/sessions/${id}`)
export const deleteSession = (id: number) => request<void>('DELETE', `/api/sessions/${id}`)
export const phaseAction = (action: 'advance' | 'repeat' | 'early') => request<{ phase: string }>('POST', '/api/phase', { action })
export const getSettings = () => request<Settings>('GET', '/api/settings')
export const putSettings = (patch: SettingsPatch) =>
  request<Settings>('PUT', '/api/settings', patch)
export const offer = (action: 'accept' | 'dismiss') => request<Settings>('POST', `/api/offer/${action}`)
export const getBody = (days = 180) => request<{ metrics: BodyMetric[]; avg7: { date: string; weight_kg: number }[] }>('GET', `/api/body-metrics?days=${days}`)
export const postBody = (b: BodyInput) => request<BodyMetric>('POST', '/api/body-metrics', b)
export const deleteBody = (id: number) => request<void>('DELETE', `/api/body-metrics/${id}`)
export const getProgress = () => request<Progress>('GET', '/api/progress')
export const getPushKey = () => request<{ key: string }>('GET', '/api/push/key')
export const pushSubscribe = (sub: { endpoint: string; keys: { p256dh: string; auth: string } }) => request<void>('POST', '/api/push/subscribe', sub)
export const pushTest = () => request<{ sent: number }>('POST', '/api/push/test')
