import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, getToday, postSession, request } from './api'

function reply(status: number, body: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

afterEach(() => vi.unstubAllGlobals())

describe('api client', () => {
  it('parses JSON responses', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply(200, { date: '2026-12-07' })))
    expect((await getToday()).date).toBe('2026-12-07')
  })

  it('throws ApiError with the server message on 4xx', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply(409, { error: 'setup required' })))
    const err = await getToday().catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(409)
    expect(err.message).toBe('setup required')
  })

  it('sends JSON bodies with the method', async () => {
    const f = vi.fn(async (_url: string, _init?: RequestInit) => reply(201, { id: 1, changes: [] }))
    vi.stubGlobal('fetch', f)
    await postSession({ client_id: 'x' } as never)
    const [url, init] = f.mock.calls[0]
    expect(url).toBe('/api/sessions')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({ client_id: 'x' })
  })

  it('returns undefined for 204', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })))
    expect(await request('DELETE', '/api/sessions/1')).toBeUndefined()
  })

  it('times out and aborts', async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise((_res, rej) => init?.signal?.addEventListener('abort', () => rej(new DOMException('aborted', 'AbortError')))),
      ),
    )
    const p = getToday().catch((e) => e)
    await vi.advanceTimersByTimeAsync(8001)
    const err = await p
    vi.useRealTimers()
    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(0)
    expect(err.message).toMatch(/timed out/i)
  })
})
