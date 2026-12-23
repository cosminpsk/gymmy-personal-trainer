import { describe, expect, it, vi } from 'vitest'
import { Outbox } from './outbox.svelte'
import { Player } from './player.svelte'
import { memoryStorage, testComplex, testPerSide, testPlan } from './testdata'
import type { SessionPlan, SessionSaved } from './types'

const saved: SessionSaved = { id: 7, changes: [], phase_complete_now: false }

function setup(storage = memoryStorage(), plan: SessionPlan | null = testPlan()) {
  let t = 1_000_000
  const send = vi.fn(async () => saved)
  const outbox = new Outbox({ storage, send })
  const p = new Player({ storage, outbox, now: () => t, newId: () => 'w-1' })
  if (plan) p.start(plan, '2026-12-23', testPerSide)
  /** Lets time pass as the screen does: a tick every quarter second. */
  const run = (secs: number) => {
    for (let i = 0; i < secs * 4; i++) {
      t += 250
      p.tick()
    }
  }
  return { p, storage, send, run, jump: (ms: number) => (t += ms), now: () => t }
}

describe('Player', () => {
  it('starts running at "get ready" and walks the flow by itself', () => {
    const { p, run } = setup()
    expect(p.segment?.kind).toBe('ready')
    expect(p.running).toBe(true)
    run(10)
    expect(p.segment?.kind).toBe('warmup')
    run(30)
    expect(p.segment).toMatchObject({ kind: 'work', ex: 0, round: 0 })
  })

  it('logs each slot at its target when the time is up, through to the finish', () => {
    const { p, run } = setup()
    run(10 + 30 + 120 + 30 + 120 + 60)
    expect(p.finished).toBe(true)
    expect(p.running).toBe(false)
    expect([p.sets(0), p.sets(1)]).toEqual([[8, 8], [20, 20]])
  })

  it('adjusted reps are logged and carry over to the next round', () => {
    const { p, run } = setup()
    run(40)
    p.adjustReps(-2)
    expect(p.repsNow()).toBe(6)
    run(60 + 60 + 30)
    expect(p.segment).toMatchObject({ kind: 'work', ex: 0, round: 1 })
    expect(p.repsNow()).toBe(6)
    p.adjustReps(-20)
    expect(p.repsNow()).toBe(1)
  })

  it('next counts the move once it is under way, and skips it at the start', () => {
    const { p, run } = setup()
    run(40)
    run(12)
    p.next()
    expect(p.sets(0)).toEqual([8])
    p.next()
    expect(p.sets(1)).toEqual([])
    expect(p.segment?.kind).toBe('breather')
  })

  it('back restarts the slot, then goes to the one before, taking its log back', () => {
    const { p, run } = setup()
    run(40 + 60 + 10)
    p.back()
    expect(p.segment).toMatchObject({ ex: 1 })
    expect(p.elapsed()).toBe(0)
    p.back()
    expect(p.segment).toMatchObject({ ex: 0 })
    expect(p.sets(0)).toEqual([])
  })

  it('pause stops the clock; a slow tick never skips a slot', () => {
    const { p, run, jump } = setup()
    run(4)
    p.pause()
    jump(60_000)
    p.tick()
    expect(p.leftMs()).toBe(6000)
    p.go()
    jump(600_000) // the phone slept
    p.tick()
    expect(p.segment?.kind).toBe('warmup')
    expect(p.leftMs()).toBe(29_000)
  })

  it('stop keeps what is done', () => {
    const { p, run } = setup()
    run(40 + 60)
    p.stop()
    expect(p.finished).toBe(true)
    expect(p.anythingLogged).toBe(true)
    expect(p.sets(0)).toEqual([8])
  })

  it('comes back paused from storage, and drops the old screen’s state', () => {
    const storage = memoryStorage()
    storage.setItem('gymmy.active', '{"step":{"kind":"warmup"}}')
    const a = setup(storage)
    a.run(45)
    const b = setup(storage, null)
    b.jump(45_000)
    expect(b.p.resume()).toBe(true)
    expect(storage.getItem('gymmy.active')).toBeNull()
    expect(b.p.running).toBe(false)
    expect(b.p.segment).toMatchObject({ kind: 'work', ex: 0 })
    expect(b.p.leftMs()).toBe(55_000)
    const c = setup(storage, null)
    c.jump(3_600_000)
    c.p.resume()
    expect(c.p.leftMs()).toBe(55_000)
  })

  it('gives a slot back when the app was closed until after it ended', () => {
    const storage = memoryStorage()
    setup(storage).run(41)
    const b = setup(storage, null)
    b.jump(3_600_000)
    b.p.resume()
    expect(b.p.leftMs()).toBe(60_000)
  })

  it('resume is false when nothing (or nonsense) is stored', () => {
    expect(setup(memoryStorage(), null).p.resume()).toBe(false)
    const s = memoryStorage()
    s.setItem('gymmy.workout', '{oops')
    expect(setup(s, null).p.resume()).toBe(false)
  })

  it('sends one rating for all, with exceptions, and none for skipped moves', async () => {
    const { p, run, send, storage, now, jump } = setup()
    const started = new Date(now()).toISOString()
    run(40 + 60)
    p.next()
    p.stop()
    const ended = new Date(now()).toISOString()
    jump(3_600_000) // the finish screen sat open
    expect(await p.finish('ok', { 0: 'hard' })).toEqual(saved)
    expect(send).toHaveBeenCalledWith({
      client_id: 'w-1', date: '2026-12-23', kind: 'strength', template_id: 'base-a', phase: 'foundation',
      started_at: started, finished_at: ended, notes: '',
      exercises: [
        { slot_id: 'hinge', exercise_id: 'kb-deadlift', unit: 'reps', per_side: false, target_sets: 2, target: 8, load_kg: 12, sets: [8], rating: 'hard' },
        { slot_id: 'carry', exercise_id: 'suitcase-carry', unit: 'secs', per_side: true, target_sets: 2, target: 20, load_kg: 12, sets: [], rating: '' },
      ],
    })
    expect(p.active).toBeNull()
    expect(storage.getItem('gymmy.workout')).toBeNull()
    expect(p.result?.saved).toEqual(saved)
  })

  it('a complex counts whole rounds against one clock', () => {
    const { p, run } = setup(memoryStorage(), testComplex())
    run(10)
    expect(p.segment?.kind).toBe('amrap')
    p.roundDone()
    p.roundDone()
    p.roundDone()
    p.undoRound()
    expect(p.rounds()).toBe(2)
    run(20 * 60)
    expect(p.finished).toBe(true)
    expect(p.toPayload('x', 'ok').exercises.map((e) => e.sets)).toEqual([[5, 5], [5, 5]])
  })

  it('discard drops the workout', () => {
    const { p, storage } = setup()
    p.discard()
    expect(p.active).toBeNull()
    expect(storage.getItem('gymmy.workout')).toBeNull()
  })
})
