import { describe, expect, it, vi } from 'vitest'
import { ApiError } from './api'
import { Outbox } from './outbox.svelte'
import { memoryStorage } from './testdata'
import type { SessionPayload, SessionSaved } from './types'

const payload = (id: string) => ({ client_id: id, date: '2026-12-07' }) as SessionPayload
const saved: SessionSaved = { id: 1, changes: [], swing_unlocked_now: false, phase_complete_now: false }

describe('Outbox', () => {
  it('sends straight away when it can', async () => {
    const send = vi.fn(async () => saved)
    const box = new Outbox({ storage: memoryStorage(), send })
    expect(await box.submit(payload('a'))).toEqual(saved)
    expect(box.items).toHaveLength(0)
  })

  it('outbox retries keep client_id', async () => {
    const bodies: string[] = []
    let calls = 0
    const send = vi.fn(async (p: SessionPayload) => {
      bodies.push(p.client_id)
      if (calls++ === 0) throw new ApiError(0, 'offline')
      return saved
    })
    const storage = memoryStorage()
    const box = new Outbox({ storage, send })
    expect(await box.submit(payload('w-1'))).toBe('queued')
    expect(box.items).toHaveLength(1)
    // survives a reload
    const again = new Outbox({ storage, send })
    expect(again.items).toHaveLength(1)
    expect(await again.flush()).toEqual({ synced: 1, failed: 0 })
    expect(bodies).toEqual(['w-1', 'w-1'])
    expect(again.items).toHaveLength(0)
  })

  it('a 5xx is queued for later', async () => {
    const box = new Outbox({ storage: memoryStorage(), send: async () => { throw new ApiError(502, 'bad gateway') } })
    expect(await box.submit(payload('b'))).toBe('queued')
  })

  it('a validation refusal is thrown on submit', async () => {
    const box = new Outbox({ storage: memoryStorage(), send: async () => { throw new ApiError(400, 'bad date') } })
    await expect(box.submit(payload('c'))).rejects.toThrow('bad date')
    expect(box.items).toHaveLength(0)
  })

  it('a refusal while flushing keeps the item with its error', async () => {
    let fail: ApiError = new ApiError(0, 'offline')
    const box = new Outbox({ storage: memoryStorage(), send: async () => { throw fail } })
    await box.submit(payload('d'))
    fail = new ApiError(400, 'unknown exercise')
    expect(await box.flush()).toEqual({ synced: 0, failed: 1 })
    expect(box.items[0].error).toBe('unknown exercise')
    expect(box.pending).toBe(0)
  })
})
