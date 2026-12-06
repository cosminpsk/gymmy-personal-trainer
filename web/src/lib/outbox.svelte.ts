// Finished workouts that couldn't be sent wait here (in localStorage) until
// they can. Each carries the client_id made when the workout started, so the
// server saves it once even if it's sent again after a lost reply.
import { ApiError, postSession } from './api'
import type { SessionPayload, SessionSaved } from './types'

export interface Pending {
  payload: SessionPayload
  queued_at: string
  error?: string // the server refused it; kept so nothing disappears silently
}

interface Storage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

const KEY = 'gymmy.outbox'

// Answers that mean the workout itself is wrong; resending won't change them.
const refused = (e: unknown) => e instanceof ApiError && [400, 409, 413, 422].includes(e.status)

export class Outbox {
  items = $state<Pending[]>([])
  pending = $derived(this.items.filter((p) => !p.error).length)
  #storage?: Storage
  #send: (p: SessionPayload) => Promise<SessionSaved>
  #running: Promise<{ synced: number; failed: number }> | null = null

  constructor(opts: { storage?: Storage; send?: (p: SessionPayload) => Promise<SessionSaved> }) {
    this.#storage = opts.storage
    this.#send = opts.send ?? postSession
    try {
      this.items = JSON.parse(this.#storage?.getItem(KEY) ?? '[]')
    } catch {
      this.items = []
    }
  }

  #persist() {
    try {
      this.#storage?.setItem(KEY, JSON.stringify(this.items))
    } catch {
      /* storage full or blocked */
    }
  }

  /** Sends now; on a network/server failure queues it and returns 'queued'. Refusals are thrown. */
  async submit(payload: SessionPayload): Promise<SessionSaved | 'queued'> {
    try {
      return await this.#send(payload)
    } catch (e) {
      if (refused(e)) throw e
      if (!this.items.some((p) => p.payload.client_id === payload.client_id)) {
        this.items.push({ payload, queued_at: new Date().toISOString() })
        this.#persist()
      }
      return 'queued'
    }
  }

  /** Sends what's queued, oldest first; stops at the first network failure. */
  flush(): Promise<{ synced: number; failed: number }> {
    return (this.#running ??= this.#run().finally(() => (this.#running = null)))
  }

  async #run() {
    let synced = 0
    let failed = 0
    for (const item of [...this.items]) {
      if (item.error) continue
      try {
        await this.#send(item.payload)
        this.items = this.items.filter((p) => p.payload.client_id !== item.payload.client_id)
        synced++
      } catch (e) {
        if (!refused(e)) break
        const p = this.items.find((p) => p.payload.client_id === item.payload.client_id)
        if (p) p.error = (e as Error).message
        failed++
      } finally {
        this.#persist()
      }
    }
    return { synced, failed }
  }

  /** Removes a queued workout (e.g. one the server refused). */
  remove(clientId: string) {
    this.items = this.items.filter((p) => p.payload.client_id !== clientId)
    this.#persist()
  }
}

export const outbox = new Outbox({ storage: typeof localStorage === 'undefined' ? undefined : localStorage })
