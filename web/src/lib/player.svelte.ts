// The workout in progress. Every change is written to localStorage, so closing
// the app or locking the phone never loses a set.
import { Outbox, outbox as defaultOutbox } from './outbox.svelte'
import type { Rating, SessionPayload, SessionPlan, SessionSaved } from './types'

export type Step = { kind: 'warmup' } | { kind: 'exercise'; index: number } | { kind: 'amrap' } | { kind: 'finisher' } | { kind: 'summary' }

/** A complex's clock: running while endsAt is set, otherwise paused with leftMs to go. */
export interface AmrapClock {
  endsAt: number | null
  leftMs: number
}

export interface ActiveWorkout {
  clientId: string
  date: string
  startedAt: string
  plan: SessionPlan
  step: Step
  warmupDone: boolean[]
  sets: number[][]
  ratings: (Rating | null)[]
  restEndsAt: number | null
  finisher: { roundsDone: number; rating: Rating | null } | null
  /** Complexes only. Each round done logs one set of its target on every move. */
  amrap?: AmrapClock | null
}

interface Storage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const KEY = 'gymmy.active'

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

  start(plan: SessionPlan, today: string) {
    this.result = null
    this.active = {
      clientId: this.#newId(),
      date: today,
      startedAt: new Date(this.#now()).toISOString(),
      plan,
      step: { kind: 'summary' },
      warmupDone: (plan.warmup ?? []).map(() => false),
      sets: plan.exercises.map(() => []),
      ratings: plan.exercises.map(() => null),
      restEndsAt: null,
      finisher: plan.finisher ? { roundsDone: 0, rating: null } : null,
      amrap: plan.amrap_mins ? { endsAt: null, leftMs: plan.amrap_mins * 60_000 } : null,
    }
    this.active.step = this.#steps()[0]
    this.#save()
  }

  resume(): boolean {
    try {
      const raw = this.#storage?.getItem(KEY)
      if (!raw) return false
      this.active = JSON.parse(raw)
      return this.active !== null
    } catch {
      return false
    }
  }

  #index(): number | null {
    const s = this.active?.step
    return s?.kind === 'exercise' ? s.index : null
  }

  toggleWarmup(i: number) {
    if (!this.active) return
    this.active.warmupDone[i] = !this.active.warmupDone[i]
    this.#save()
  }

  /** Logs the next set (default: the target) and starts the rest timer unless it was the last set. */
  logSet(value?: number) {
    const i = this.#index()
    if (i === null || !this.active) return
    const ex = this.active.plan.exercises[i]
    const sets = this.active.sets[i]
    if (sets.length >= ex.sets) return
    sets.push(Math.max(0, Math.round(value ?? ex.target)))
    this.active.restEndsAt = sets.length < ex.sets && ex.rest_secs > 0 ? this.#now() + ex.rest_secs * 1000 : null
    this.#save()
  }

  editSet(setNo: number, value: number) {
    const i = this.#index()
    if (i === null || !this.active || setNo >= this.active.sets[i].length) return
    this.active.sets[i][setNo] = Math.max(0, Math.round(value))
    this.#save()
  }

  undoSet() {
    const i = this.#index()
    if (i === null || !this.active) return
    this.active.sets[i].pop()
    this.active.restEndsAt = null
    this.#save()
  }

  /** Adds seconds to the running rest (negative to shorten); null ends it. */
  adjustRest(deltaSecs: number | null) {
    if (!this.active || this.active.restEndsAt === null) return
    this.active.restEndsAt = deltaSecs === null ? null : Math.max(this.#now(), this.active.restEndsAt + deltaSecs * 1000)
    this.#save()
  }

  rate(r: Rating) {
    const i = this.#index()
    if (i === null || !this.active) return
    this.active.ratings[i] = r
    this.#save()
  }

  skip() {
    const i = this.#index()
    if (i === null || !this.active) return
    this.active.sets[i] = []
    this.active.ratings[i] = null
    this.next()
  }

  #steps(): Step[] {
    const a = this.active!
    const out: Step[] = []
    if (a.plan.warmup?.length) out.push({ kind: 'warmup' })
    if (a.plan.amrap_mins) out.push({ kind: 'amrap' })
    else a.plan.exercises.forEach((_, index) => out.push({ kind: 'exercise', index }))
    if (a.plan.finisher) out.push({ kind: 'finisher' })
    out.push({ kind: 'summary' })
    return out
  }

  #move(delta: number) {
    if (!this.active) return
    const steps = this.#steps()
    const cur = JSON.stringify(this.active.step)
    const at = steps.findIndex((s) => JSON.stringify(s) === cur)
    this.active.step = steps[Math.min(Math.max(at + delta, 0), steps.length - 1)]
    this.active.restEndsAt = null
    this.#save()
  }

  next() {
    this.#move(1)
  }

  back() {
    this.#move(-1)
  }

  goTo(step: Step) {
    if (!this.active) return
    this.active.step = step
    this.active.restEndsAt = null
    this.#save()
  }

  finisherRound() {
    const f = this.active?.finisher
    if (!f || !this.active?.plan.finisher) return
    f.roundsDone = Math.min(f.roundsDone + 1, this.active.plan.finisher.rounds)
    this.#save()
  }

  rateFinisher(r: Rating) {
    if (!this.active?.finisher) return
    this.active.finisher.rating = r
    this.#save()
  }

  /** Milliseconds left on a complex's clock (0 when time is up). */
  amrapLeft(): number {
    const c = this.active?.amrap
    if (!c) return 0
    return c.endsAt === null ? c.leftMs : Math.max(0, c.endsAt - this.#now())
  }

  /** Starts or resumes the complex's clock. */
  amrapGo() {
    const c = this.active?.amrap
    if (!c || c.endsAt !== null || c.leftMs <= 0) return
    c.endsAt = this.#now() + c.leftMs
    this.#save()
  }

  amrapPause() {
    const c = this.active?.amrap
    if (!c || c.endsAt === null) return
    c.leftMs = this.amrapLeft()
    c.endsAt = null
    this.#save()
  }

  /** One full round of the complex: a set at target on every move. */
  amrapRound() {
    const a = this.active
    if (!a?.amrap) return
    a.plan.exercises.forEach((e, i) => a.sets[i].push(e.target))
    this.#save()
  }

  amrapUndo() {
    const a = this.active
    if (!a?.amrap) return
    a.sets.forEach((s) => s.pop())
    this.#save()
  }

  /** Rounds done in a complex. */
  amrapRounds(): number {
    return Math.max(0, ...(this.active?.sets.map((s) => s.length) ?? []))
  }

  /** One rating for the whole complex, kept on every move. */
  rateAll(r: Rating) {
    if (!this.active) return
    this.active.ratings = this.active.ratings.map(() => r)
    this.#save()
  }

  toPayload(finishedAt: string): SessionPayload {
    const a = this.active!
    const f = a.plan.finisher
    return {
      client_id: a.clientId,
      date: a.date,
      kind: a.plan.kind,
      template_id: a.plan.template_id,
      phase: a.plan.phase,
      started_at: a.startedAt,
      finished_at: finishedAt,
      notes: '',
      exercises: a.plan.exercises.map((e, i) => ({
        slot_id: e.slot_id,
        exercise_id: e.exercise_id,
        unit: e.unit,
        per_side: e.per_side,
        target_sets: e.sets,
        target: e.target,
        load_kg: e.load_kg,
        sets: [...a.sets[i]],
        rating: a.sets[i].length ? (a.ratings[i] ?? '') : '',
      })),
      finisher:
        f && a.finisher && a.finisher.roundsDone > 0
          ? { finisher_id: f.id, level: f.level, rounds_planned: f.rounds, rounds_done: a.finisher.roundsDone, rating: a.finisher.rating ?? '' }
          : null,
    }
  }

  /** Saves the workout (or queues it offline) and clears it from the device. */
  async finish(): Promise<SessionSaved | 'queued'> {
    if (!this.active) throw new Error('no workout in progress')
    const payload = this.toPayload(new Date(this.#now()).toISOString())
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
