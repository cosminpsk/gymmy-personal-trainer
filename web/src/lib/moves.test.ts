import { describe, expect, it } from 'vitest'
import catalog from '../../../internal/catalog/catalog.json'
import { MOVES } from './moves'
import { BELL_R, FLOOR, JOINTS, RADIUS, VIEW, bellAt, cycleMs, place, sample, sideJoint } from './rig'

const ids = new Set(catalog.exercises.map((e) => e.id))

describe('MOVES', () => {
  it('covers the first workout and the hip flexor stretch', () => {
    for (const id of ['kb-deadlift', 'box-goblet-squat', 'kb-floor-press', 'dead-bug', 'suitcase-carry', 'hip-flexor-stretch']) {
      expect(MOVES[id], id).toBeDefined()
    }
  })

  for (const [id, move] of Object.entries(MOVES)) {
    describe(id, () => {
      it('is a catalog exercise', () => {
        expect(ids.has(id)).toBe(true)
      })

      // Two full cycles on each side, 200 samples each.
      const span = cycleMs(move) * (move.cyclesPerSide ?? 1) * (move.perSide ? 2 : 1)
      const times = Array.from({ length: 200 }, (_, i) => (i / 200) * span)

      it('never sinks into the floor and stays in frame', () => {
        for (const t of times) {
          const s = sample(move, t)
          const p = place(move, s.pose, s.side)
          for (const j of JOINTS) {
            expect(p[j].y + RADIUS[j], `${j} at ${t}ms`).toBeLessThanOrEqual(FLOOR + 1.5)
            expect(p[j].y - RADIUS[j], `${j} at ${t}ms`).toBeGreaterThanOrEqual(2)
            expect(p[j].x, `${j} at ${t}ms`).toBeGreaterThanOrEqual(4)
            expect(p[j].x, `${j} at ${t}ms`).toBeLessThanOrEqual(VIEW.w - 4)
          }
          const b = bellAt(move, p, s.side)
          if (b) expect(b.y + BELL_R, `bell at ${t}ms`).toBeLessThanOrEqual(FLOOR + 1)
        }
      })

      it('keeps its grounded joints on the floor', () => {
        for (const t of times) {
          const s = sample(move, t)
          const p = place(move, s.pose, s.side)
          for (const g of move.grounded ?? []) {
            const j = sideJoint(g, s.side)
            expect(Math.abs(p[j].y + RADIUS[j] - FLOOR), `${j} at ${t}ms`).toBeLessThanOrEqual(3)
          }
        }
      })
    })
  }
})
