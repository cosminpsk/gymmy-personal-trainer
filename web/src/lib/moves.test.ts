import { describe, expect, it } from 'vitest'
import catalog from '../../../internal/catalog/catalog.json'
import { MOVES, MOVE_ALIASES, moveFor } from './moves'
import { BELL3, place3 } from './place3d'
import { J3S, RADIUS3, type J3 } from './pose3d'
import { cycleMs } from './rig'

const ids = new Set(catalog.exercises.map((e) => e.id))
const swap = (j: J3, side: 0 | 1): J3 => (side ? (j.replace(/[LR]$/, (s) => (s === 'L' ? 'R' : 'L')) as J3) : j)

describe('MOVES', () => {
  it('covers every catalog exercise', () => {
    const missing = [...ids].filter((id) => !moveFor(id))
    expect(missing).toEqual([])
  })

  it('only names catalog exercises, directly or through an alias', () => {
    for (const id of [...Object.keys(MOVES), ...Object.keys(MOVE_ALIASES)]) expect(ids.has(id), id).toBe(true)
  })

  it('resolves every alias to a real move with a non-zero cycle', () => {
    for (const [id, a] of Object.entries(MOVE_ALIASES)) {
      expect(MOVES[a.base], `${id} → ${a.base}`).toBeDefined()
      expect(cycleMs(moveFor(id)!), id).toBeGreaterThan(0)
    }
  })

  it('times the goblet squat variations as the catalog describes', () => {
    const base = MOVES['goblet-squat']
    const tempo = moveFor('goblet-squat-tempo')!
    expect(tempo.frames[0].move, 'three seconds down').toBeGreaterThanOrEqual(3000)
    expect(tempo.frames[1].move, 'normal speed up').toBe(base.frames[1].move)
    const pause = moveFor('goblet-squat-pause')!
    expect(pause.frames[1].hold, 'two-second pause').toBeGreaterThanOrEqual(2000)
    expect(pause.frames[0].move).toBe(base.frames[0].move)
    const hold = moveFor('goblet-squat-hold')!
    expect(hold.frames).toHaveLength(1)
    expect(hold.frames[0].pose).toEqual(base.frames[1].pose)
  })

  for (const [id, move] of Object.entries(MOVES)) {
    describe(id, () => {
      const cycle = cycleMs(move) * (move.cyclesPerSide ?? 1)
      const sides = move.perSide ? 2 : 1
      // Two full cycles on each side, 200 samples each.
      const spans = Array.from({ length: sides }, (_, s) => ({ start: s * cycle, end: (s + 1) * cycle }))
      const samples = spans.map(({ start, end }) => Array.from({ length: 200 }, (_, i) => start + (i / 200) * (end - start)))

      it('never sinks into the floor', () => {
        for (const t of samples.flat()) {
          const p = place3(move, t)
          for (const j of J3S) expect(p.joints[j][1] - RADIUS3[j], `${j} at ${t}ms`).toBeGreaterThanOrEqual(-0.005)
          if (p.bell) expect(p.bell[1] - BELL3.r, `bell at ${t}ms`).toBeGreaterThanOrEqual(-0.005)
        }
      })

      it('keeps grounded joints on the floor', () => {
        for (const t of samples.flat()) {
          const p = place3(move, t)
          for (const g of move.grounded ?? []) {
            const j = swap(g, p.side)
            expect(Math.abs(p.joints[j][1] - RADIUS3[j]), `${j} at ${t}ms`).toBeLessThanOrEqual(0.03)
          }
        }
      })

      it('keeps planted joints from sliding', () => {
        for (const times of samples) {
          const first = place3(move, times[0])
          for (const t of times) {
            const p = place3(move, t)
            for (const g of move.planted ?? []) {
              const j = swap(g, p.side)
              const d = Math.hypot(p.joints[j][0] - first.joints[j][0], p.joints[j][2] - first.joints[j][2])
              expect(d, `${j} at ${t}ms`).toBeLessThanOrEqual(0.02)
            }
          }
        }
      })

      it('keeps the bell in reach of its hand', () => {
        for (const t of samples.flat()) {
          const p = place3(move, t)
          if (!p.bell || !p.bellHand) continue
          const w = p.bellHand === 'both'
            ? ([0, 1, 2] as const).map((i) => (p.joints.wristL[i] + p.joints.wristR[i]) / 2)
            : p.joints[p.bellHand === 'L' ? 'wristL' : 'wristR']
          const d = Math.hypot(p.bell[0] - w[0], p.bell[1] - w[1], p.bell[2] - w[2])
          expect(d, `bell at ${t}ms`).toBeLessThanOrEqual(0.25)
        }
      })
    })
  }
})
