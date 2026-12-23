// The workout in progress: a clock that walks through the flow (flow.ts) and
// logs each slot as it ends. Every change is written to localStorage, so
// closing the app or locking the phone never loses a rep.
import { buildFlow, type Segment } from './flow'
import { Outbox, outbox as defaultOutbox } from './outbox.svelte'
import type { Rating, SessionPayload, SessionPlan, SessionSaved } from './types'

export interface ActiveWorkout {
  clientId: string
  date: string
  startedAt: string
  plan: SessionPlan
  segs: Segment[]
  /** The current segment; segs.length once the clock has run out: the finish screen. */
  at: number
  /** Running while endsAt is set, otherwise paused with leftMs to go. */
  endsAt: number | null
  leftMs: number
  /** Reps (or seconds) done per exercise and round; null: skipped or not reached. */
  log: (number | null)[][]
  /** Reps for the slot on the clock, if changed from the default. */
  reps: number | null
  /** When the finish screen came up, so leaving it open doesn't stretch the workout. */
  endedAt?: string
}

interface Storage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const KEY = 'gymmy.workout'
/** The workout screen before the clocked plan kept its state here, in another shape. */
const OLD_KEY = 'gymmy.active'
/** Moving on sooner than this counts as skipping the move. */
const SKIP_MS = 10_000

export class Player {
  active = $state<ActiveWorkout | null>(null)
  result = $state<{ payload: SessionPayload; saved: SessionSaved | 'queued' } | null>(null)
  #storage?: Storage
  #outbox: Outbox
  #now: () => number
  #newId: () => string

  constructor(opts: { storage?: Storage; outbox?: Outbox; now?: () => number; newId?: () => string } = {}) {
    this.#storage = opts.storage
    this.#outbox = opts.outbox ?? defaultOutbox
    this.#now = opts.now ?? Date.now
    this.#newId = opts.newId ?? (() => crypto.randomUUID())
  }

  #save() {
    try {
      if (this.active) this.#storage?.setItem(KEY, JSON.stringify(this.active))
      else this.#storage?.removeItem(KEY)
    } catch {
      /* storage full or blocked: the workout still works in memory */
    }
  }

  /** Starts the clock on a plan. */
  start(plan: SessionPlan, today: string, perSide: (exerciseId: string) => boolean) {
    this.result = null
    const segs = buildFlow(plan, perSide)
    this.active = {
      clientId: this.#newId(),
      date: today,
      startedAt: new Date(this.#now()).toISOString(),
      plan,
      segs,
      at: 0,
      endsAt: this.#now() + segs[0].secs * 1000,
      leftMs: segs[0].secs * 1000,
      log: plan.exercises.map(() => []),
      reps: null,
    }
    this.#save()
  }

  /** Picks up a workout left on this device, paused where it was. */
  resume(): boolean {
    try {
      this.#storage?.removeItem(OLD_KEY)
      const a: ActiveWorkout | null = JSON.parse(this.#storage?.getItem(KEY) ?? 'null')
      if (!a?.segs) return false
      if (a.endsAt !== null) {
        const left = a.endsAt - this.#now()
        // Closed mid-move and the time has gone: give the whole slot back.
        a.leftMs = left > 0 ? left : (a.segs[a.at]?.secs ?? 0) * 1000
        a.endsAt = null
      }
      this.active = a
      this.#save()
      return true
    } catch {
      return false
    }
  }

  get segment(): Segment | null {
    return this.active?.segs[this.active.at] ?? null
  }

  get finished(): boolean {
    return !!this.active && this.active.at >= this.active.segs.length
  }

  get running(): boolean {
    return this.active?.endsAt != null
  }

  leftMs(): number {
    const a = this.active
    if (!a) return 0
    return a.endsAt === null ? a.leftMs : Math.max(0, a.endsAt - this.#now())
  }

  /** Seconds into the current segment. */
  elapsed(): number {
    return this.segment ? this.segment.secs - this.leftMs() / 1000 : 0
  }

  go() {
    const a = this.active
    if (!a || a.endsAt !== null || this.finished) return
    a.endsAt = this.#now() + a.leftMs
    this.#save()
  }

  pause() {
    const a = this.active
    if (!a || a.endsAt === null) return
    a.leftMs = this.leftMs()
    a.endsAt = null
    this.#save()
  }

  /** Moves on when the clock has run out. Call it often. */
  tick() {
    const a = this.active
    if (!a || a.endsAt === null || this.finished) return
    const over = this.#now() - a.endsAt
    if (over < 0) return
    this.#logSlot(true)
    this.#enter(a.at + 1, Math.min(over, 1000)) // keep the beat, but never lose a slot to a slow phone
  }

  /** The next segment now. A slot left early counts as done unless it had only just begun. */
  next() {
    const a = this.active
    if (!a || this.finished) return
    this.#logSlot(this.elapsed() * 1000 >= SKIP_MS)
    this.#enter(a.at + 1)
  }

  /** Back to the start of this segment, or to the one before if it has only just begun. */
  back() {
    const a = this.active
    if (!a) return
    const again = !this.finished && this.elapsed() > 3
    const to = Math.max(0, again ? a.at : a.at - 1)
    const s = a.segs[to]
    if (s.kind === 'work') a.log[s.ex][s.round] = null
    this.#enter(to)
  }

  /** Straight to the finish screen; what's done stays done. */
  stop() {
    const a = this.active
    if (!a || this.finished) return
    this.#enter(a.segs.length)
  }

  #enter(at: number, over = 0) {
    const a = this.active!
    const wasRunning = a.endsAt !== null
    a.at = at
    a.reps = null
    const ms = (a.segs[at]?.secs ?? 0) * 1000 - over
    a.leftMs = Math.max(0, ms)
    a.endedAt = at >= a.segs.length ? new Date(this.#now()).toISOString() : undefined
    a.endsAt = wasRunning && at < a.segs.length ? this.#now() + a.leftMs : null
    this.#save()
  }

  #logSlot(done: boolean) {
    const a = this.active!
    const s = a.segs[a.at]
    if (s?.kind === 'work') a.log[s.ex][s.round] = done ? this.repsNow() : null
  }

  /** Reps for the slot on the clock: as set with −/+, else as last round, else the target. */
  repsNow(): number {
    const a = this.active
    const s = this.segment
    if (!a || s?.kind !== 'work') return 0
    if (a.reps !== null) return a.reps
    for (let r = s.round - 1; r >= 0; r--) if (a.log[s.ex][r]) return a.log[s.ex][r]!
    return a.plan.exercises[s.ex].target
  }

  adjustReps(delta: number) {
    const a = this.active
    if (!a || this.segment?.kind !== 'work') return
    a.reps = Math.max(1, this.repsNow() + delta)
    this.#save()
  }

  /** One full round of a complex: a set at target on every move. */
  roundDone() {
    const a = this.active
    if (!a?.plan.amrap_mins) return
    a.plan.exercises.forEach((e, i) => a.log[i].push(e.target))
    this.#save()
  }

  undoRound() {
    const a = this.active
    if (!a?.plan.amrap_mins) return
    a.log.forEach((l) => l.pop())
    this.#save()
  }

  /** Full rounds of a complex so far. */
  rounds(): number {
    return Math.max(0, ...(this.active?.log.map((l) => l.length) ?? []))
  }

  /** Sets done of each exercise. */
  sets(i: number): number[] {
    return (this.active?.log[i] ?? []).filter((v): v is number => v !== null && v > 0)
  }

  get anythingLogged(): boolean {
    return !!this.active?.plan.exercises.some((_, i) => this.sets(i).length > 0)
  }

  toPayload(finishedAt: string, rating: Rating, own: Record<number, Rating> = {}): SessionPayload {
    const a = this.active!
    return {
      client_id: a.clientId,
      date: a.date,
      kind: a.plan.kind,
      template_id: a.plan.template_id,
      phase: a.plan.phase,
      started_at: a.startedAt,
      finished_at: finishedAt,
      notes: '',
      exercises: a.plan.exercises.map((e, i) => {
        const sets = this.sets(i)
        return {
          slot_id: e.slot_id,
          exercise_id: e.exercise_id,
          unit: e.unit,
          per_side: e.per_side,
          target_sets: e.sets,
          target: e.target,
          load_kg: e.load_kg,
          sets,
          rating: sets.length ? (own[i] ?? rating) : '',
        }
      }),
    }
  }

  /** Saves the workout (or queues it offline) and clears it from the device. */
  async finish(rating: Rating, own: Record<number, Rating> = {}): Promise<SessionSaved | 'queued'> {
    if (!this.active) throw new Error('no workout in progress')
    const payload = this.toPayload(this.active.endedAt ?? new Date(this.#now()).toISOString(), rating, own)
    const saved = await this.#outbox.submit(payload)
    this.result = { payload, saved }
    this.active = null
    this.#save()
    return saved
  }

  discard() {
    this.active = null
    this.#save()
  }
}

export const player = new Player({ storage: typeof localStorage === 'undefined' ? undefined : localStorage })
