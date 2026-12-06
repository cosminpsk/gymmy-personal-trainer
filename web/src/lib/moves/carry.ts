// Carries: walking tall with the bell held one way. The legs walk in place;
// the free (right) arm swings; the bell arm holds still. Angles: rig.ts.
import type { BellStyle, Move, Pose } from '../rig'
import { stand } from './base'

// Four steps of a walk: legs and the free arm's swing.
const STEPS: Partial<Pose>[] = [
  { thighL: 20, shinL: 20, footL: 105, thighR: -15, shinR: -30, footR: 75, armR: 18, forearmR: 30 },
  { thighR: 18, shinR: -30, footR: 70, forearmR: 8 },
  { thighR: 20, shinR: 20, footR: 105, thighL: -15, shinL: -30, footL: 75, armR: -15, forearmR: -8 },
  { thighL: 18, shinL: -30, footL: 70, forearmR: 8 },
]

const carry = (style: BellStyle, bellArm: Partial<Pose>, stepMs = 420): Move => ({
  perSide: true,
  cyclesPerSide: 3,
  bell: { hand: 'L', style },
  frames: STEPS.map((step) => ({ pose: { ...stand, ...step, ...bellArm }, hold: 0, move: stepMs, effort: 1 })),
})

export const CARRY: Record<string, Move> = {
  // Bell hanging at the side; don't lean toward it.
  'suitcase-carry': carry('hang', {}),
  // Bell in the rack: wrist straight, elbow tucked; stay upright.
  'rack-carry': carry('rack', { armL: 12, armLOut: 10, forearmL: 165, forearmLOut: -38 }),
  // Bell locked overhead, biceps by the ear; ribs down, walk slowly.
  'overhead-carry': carry('stack', { armL: 172, armLOut: 10, forearmL: 176, forearmLOut: 6 }, 520),
}
