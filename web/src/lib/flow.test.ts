import { describe, expect, it } from 'vitest'
import catalog from '../../../internal/catalog/catalog.json'
import { buildFlow, cuesFor, holdParts, segmentMove } from './flow'
import { stills, thumb } from './stills'
import { testComplex, testPerSide, testPlan } from './testdata'

const name = (id: string) => id
const segs = buildFlow(testPlan(), testPerSide)

describe('buildFlow', () => {
  it('runs ready, warm-up, rounds with a breather between, cool-down', () => {
    expect(segs.map((s) => s.kind)).toEqual(['ready', 'warmup', 'work', 'work', 'breather', 'work', 'work', 'cooldown'])
    expect(segs.filter((s) => s.kind === 'work').map((s) => [s.ex, s.round])).toEqual([[0, 0], [1, 0], [0, 1], [1, 1]])
  })

  it('makes a complex one long block', () => {
    expect(buildFlow(testComplex(), testPerSide)).toEqual([{ kind: 'ready', secs: 10 }, { kind: 'amrap', secs: 1200 }])
  })

  it('shows the coming move while getting ready or breathing', () => {
    expect(segmentMove(segs, 0, testPlan())).toBe('halo')
    expect(segmentMove(segs, 4, testPlan())).toBe('kb-deadlift')
    expect(segmentMove(segs, 99, testPlan())).toBe('')
  })
})

describe('holdParts', () => {
  it('fills the slot: settle, hold, switch, hold, rest', () => {
    expect(holdParts({ target: 20, per_side: true, slot_secs: 60 }).map((p) => [p.kind, p.from, p.to, p.side])).toEqual([
      ['settle', 0, 5, 0], ['hold', 5, 25, 0], ['switch', 25, 30, 0], ['hold', 30, 50, 1], ['rest', 50, 60, 0],
    ])
  })

  it('fits every timed step of the plan', () => {
    const side = new Map(catalog.exercises.map((e) => [e.id, e.per_side]))
    for (const t of catalog.templates) {
      for (const s of t.slots as { unit: string; secs?: number; chain: { id: string; max: number }[] }[]) {
        if (s.unit !== 'secs' || t.kind === 'complex') continue
        for (const l of s.chain) {
          const parts = holdParts({ target: l.max, per_side: side.get(l.id)!, slot_secs: s.secs ?? 60 })
          expect(parts.at(-1)!.to, `${t.id} ${l.id}`).toBeLessThanOrEqual(s.secs ?? 60)
        }
      }
    }
  })
})

describe('cuesFor', () => {
  const said = (at: number, reps?: number) => cuesFor(segs, at, testPlan(), name, reps).filter((c) => c.say).map((c) => [c.at, c.say])

  it('names the move and reps, then the next move before the slot ends', () => {
    expect(said(2)).toEqual([[0, 'Kb-deadlift. 8.'], [49, 'Next: suitcase-carry.']])
    expect(said(2, 10)[0]).toEqual([0, 'Kb-deadlift. 10.'])
  })
  it('talks a carry through its sides', () => {
    expect(said(3)).toEqual([[0, 'Suitcase-carry. 20 seconds each side.'], [25, 'Switch sides.'], [50, 'Rest.']])
  })
  it('announces the last round and side changes in stretches', () => {
    expect(said(4)).toEqual([[0, 'Breathe. Last round next.']])
    expect(said(7)).toEqual([[0, 'Hip-flexor-stretch.'], [30, 'Switch sides.']])
  })
  it('counts the last three seconds down', () => {
    expect(cuesFor(segs, 2, testPlan(), name).filter((c) => c.beep === 'tick').map((c) => c.at)).toEqual([57, 58, 59])
  })
  it('calls the time in a complex', () => {
    const c = cuesFor(buildFlow(testComplex(), testPerSide), 1, testComplex(), name).filter((x) => x.say)
    expect(c.map((x) => x.at)).toEqual([0, 600, 1140])
  })
})

describe('stills', () => {
  it('every exercise has at least one picture', () => {
    for (const e of catalog.exercises) expect(stills(e.id).length, e.id).toBeGreaterThan(0)
    expect(thumb('goblet-squat')).toBe('/moves/goblet-squat-1.webp')
    expect(thumb('nope')).toBe('')
  })
})
