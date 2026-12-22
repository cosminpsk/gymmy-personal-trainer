import { describe, expect, it, vi } from 'vitest'
import { Outbox } from './outbox.svelte'
import { Player } from './player.svelte'
import { memoryStorage, testComplex, testPlan } from './testdata'
import type { SessionSaved } from './types'

const saved: SessionSaved = { id: 7, changes: [], swing_unlocked_now: false, phase_complete_now: false }

function setup(storage = memoryStorage()) {
  let t = 1_000_000
  const send = vi.fn(async () => saved)
  const outbox = new Outbox({ storage, send })
  const p = new Player({ storage, outbox, now: () => t, newId: () => 'w-1' })
  return { p, storage, outbox, send, tick: (ms: number) => (t += ms), at: () => t }
}

describe('Player', () => {
  it('starts at the warm-up when the plan has one', () => {
    const { p } = setup()
    p.start(testPlan(), '2026-12-07')
    expect(p.active?.step).toEqual({ kind: 'warmup' })
    expect(p.active?.sets).toEqual([[], []])
  })

  it('starts at the first exercise when there is no warm-up', () => {
    const { p } = setup()
    p.start({ ...testPlan(), warmup: null }, '2026-12-07')
    expect(p.active?.step).toEqual({ kind: 'exercise', index: 0 })
  })

  it('logSet defaults to target and starts rest', () => {
    const { p, at } = setup()
    p.start(testPlan(), '2026-12-07')
    p.next()
    p.logSet()
    expect(p.active?.sets[0]).toEqual([8])
    expect(p.active?.restEndsAt).toBe(at() + 90_000)
  })

  it('last set does not start rest, and extra taps are ignored', () => {
    const { p } = setup()
    p.start(testPlan(), '2026-12-07')
    p.next()
    p.logSet()
    p.logSet(7)
    p.logSet()
    expect(p.active?.restEndsAt).toBeNull()
    p.logSet()
    expect(p.active?.sets[0]).toEqual([8, 7, 8])
  })

  it('undo removes last set and clears rest', () => {
    const { p } = setup()
    p.start(testPlan(), '2026-12-07')
    p.next()
    p.logSet()
    p.undoSet()
    expect(p.active?.sets[0]).toEqual([])
    expect(p.active?.restEndsAt).toBeNull()
  })

  it('editSet changes a logged set', () => {
    const { p } = setup()
    p.start(testPlan(), '2026-12-07')
    p.next()
    p.logSet()
    p.editSet(0, 6)
    expect(p.active?.sets[0]).toEqual([6])
  })

  it('skip leaves empty sets and null rating and moves on', () => {
    const { p } = setup()
    p.start(testPlan(), '2026-12-07')
    p.next()
    p.logSet()
    p.rate('ok')
    p.skip()
    expect(p.active?.sets[0]).toEqual([])
    expect(p.active?.ratings[0]).toBeNull()
    expect(p.active?.step).toEqual({ kind: 'exercise', index: 1 })
  })

  it('moves through exercises, finisher and summary', () => {
    const { p } = setup()
    p.start(testPlan(), '2026-12-07')
    p.next()
    p.next()
    expect(p.active?.step).toEqual({ kind: 'exercise', index: 1 })
    p.next()
    expect(p.active?.step).toEqual({ kind: 'finisher' })
    p.next()
    expect(p.active?.step).toEqual({ kind: 'summary' })
    p.back()
    expect(p.active?.step).toEqual({ kind: 'finisher' })
  })

  it('resumes from storage', () => {
    const storage = memoryStorage()
    const a = setup(storage)
    a.p.start(testPlan(), '2026-12-07')
    a.p.next()
    a.p.logSet()
    a.p.logSet()
    const b = setup(storage)
    expect(b.p.resume()).toBe(true)
    expect(b.p.active?.step).toEqual({ kind: 'exercise', index: 0 })
    expect(b.p.active?.sets[0]).toEqual([8, 8])
    expect(b.p.active?.restEndsAt).toBe(a.p.active?.restEndsAt)
  })

  it('resume is false when nothing is stored', () => {
    expect(setup().p.resume()).toBe(false)
  })

  it('toPayload maps plan + sets + ratings', () => {
    const { p, at } = setup()
    p.start(testPlan(), '2026-12-07')
    const started = new Date(at()).toISOString()
    p.next()
    p.logSet()
    p.logSet()
    p.logSet(6)
    p.rate('hard')
    p.next()
    p.next()
    p.finisherRound()
    p.finisherRound()
    p.finisherRound()
    p.rateFinisher('ok')
    expect(p.toPayload('2026-12-07T10:30:00.000Z')).toEqual({
      client_id: 'w-1', date: '2026-12-07', kind: 'strength', template_id: 'foundation-a', phase: 'foundation',
      started_at: started, finished_at: '2026-12-07T10:30:00.000Z', notes: '',
      exercises: [
        { slot_id: 'hinge', exercise_id: 'kb-deadlift', unit: 'reps', per_side: false, target_sets: 3, target: 8, load_kg: 12, sets: [8, 8, 6], rating: 'hard' },
        { slot_id: 'carry', exercise_id: 'suitcase-carry', unit: 'secs', per_side: true, target_sets: 2, target: 20, load_kg: 12, sets: [], rating: '' },
      ],
      finisher: { finisher_id: 'bw-circuit', level: 0, rounds_planned: 2, rounds_done: 2, rating: 'ok' },
    })
  })

  it('a finisher with no rounds done is sent as skipped', () => {
    const { p } = setup()
    p.start(testPlan(), '2026-12-07')
    expect(p.toPayload('2026-12-07T10:30:00.000Z').finisher).toBeNull()
  })

  it('finish clears active and keeps the result', async () => {
    const { p, storage, send } = setup()
    p.start(testPlan(), '2026-12-07')
    p.next()
    p.logSet()
    const r = await p.finish()
    expect(r).toEqual(saved)
    expect(send).toHaveBeenCalledOnce()
    expect(p.active).toBeNull()
    expect(storage.getItem('gymmy.active')).toBeNull()
    expect(p.result?.saved).toEqual(saved)
    expect(p.result?.payload.exercises[0].sets).toEqual([8])
  })

  it('a complex goes warm-up, AMRAP, summary', () => {
    const { p } = setup()
    p.start(testComplex(), '2026-12-08')
    expect(p.active?.step).toEqual({ kind: 'warmup' })
    p.next()
    expect(p.active?.step).toEqual({ kind: 'amrap' })
    p.next()
    expect(p.active?.step).toEqual({ kind: 'summary' })
    p.start({ ...testComplex(), warmup: null }, '2026-12-08')
    expect(p.active?.step).toEqual({ kind: 'amrap' })
  })

  it('the AMRAP clock runs from timestamps and pauses', () => {
    const { p, tick, storage } = setup()
    p.start(testComplex(), '2026-12-08')
    expect(p.amrapLeft()).toBe(20 * 60_000)
    p.amrapGo()
    tick(90_000)
    expect(p.amrapLeft()).toBe(20 * 60_000 - 90_000)
    p.amrapPause()
    tick(60_000)
    expect(p.amrapLeft()).toBe(20 * 60_000 - 90_000)
    p.amrapGo()
    const b = setup(storage) // the phone locks; the clock keeps going
    b.p.resume()
    expect(b.p.active?.amrap?.endsAt).toBe(p.active?.amrap?.endsAt)
    tick(30 * 60_000)
    expect(p.amrapLeft()).toBe(0)
  })

  it('each round logs a set at target on every move', () => {
    const { p } = setup()
    p.start(testComplex(), '2026-12-08')
    p.next()
    p.amrapRound()
    p.amrapRound()
    p.amrapRound()
    p.amrapUndo()
    expect(p.amrapRounds()).toBe(2)
    p.rateAll('ok')
    const out = p.toPayload('2026-12-08T07:25:00.000Z')
    expect(out.kind).toBe('complex')
    expect(out.finisher).toBeNull()
    expect(out.exercises.map((e) => [e.exercise_id, e.sets, e.rating])).toEqual([
      ['one-arm-clean', [5, 5], 'ok'],
      ['push-up', [5, 5], 'ok'],
    ])
  })

  it('a plan with only a finisher starts at the finisher, not the summary', () => {
    const { p } = setup()
    p.start({ ...testPlan(), warmup: null, exercises: [] }, '2026-12-07')
    expect(p.active?.step).toEqual({ kind: 'finisher' })
  })

  it('discard drops the workout', () => {
    const { p, storage } = setup()
    p.start(testPlan(), '2026-12-07')
    p.discard()
    expect(p.active).toBeNull()
    expect(storage.getItem('gymmy.active')).toBeNull()
  })
})
