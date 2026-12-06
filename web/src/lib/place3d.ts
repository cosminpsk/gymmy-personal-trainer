// Stands a move's stick skeleton on the floor at a moment in time, and puts
// the kettlebell where the hands hold it. Metres; y is up, the floor is y = 0.
import { J3S, RADIUS3, segmentDirs, skeleton, type J3, type V3 } from './pose3d'
import { mirror, sample, type Hand, type Move, type Pose } from './rig'

/** Kettlebell size: body radius and how far the body hangs below the gripping wrist. */
export const BELL3 = { r: 0.105, hang: 0.17 }

export interface Placed {
  joints: Record<J3, V3>
  bell: V3 | null
  bellHand: Hand | null
  side: 0 | 1
  effort: number
  pose: Pose
}

const swapHand = (h: Hand, side: 0 | 1): Hand => (side && h !== 'both' ? (h === 'L' ? 'R' : 'L') : h)
const swapJoint = (j: J3, side: 0 | 1): J3 => (side ? (j.replace(/[LR]$/, (s) => (s === 'L' ? 'R' : 'L')) as J3) : j)
const plus = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const times = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]

/** Which hand holds the bell in frame i: the nearest earlier frame that says, else the move's hand. */
function handAt(m: Move, i: number): Hand {
  for (let k = 0; k < m.frames.length; k++) {
    const h = m.frames[(i - k + m.frames.length) % m.frames.length].bellHand
    if (h) return h
  }
  return m.bell!.hand
}

/** Where the bell's body sits for a style, given the posed (unplaced) skeleton. */
export function bellCentre(style: NonNullable<Move['bell']>['style'], hand: Hand, j: Record<J3, V3>, pose: Pose): V3 {
  const both = hand === 'both'
  const w: V3 = both ? times(plus(j.wristL, j.wristR), 0.5) : j[hand === 'L' ? 'wristL' : 'wristR']
  const d = segmentDirs(pose)
  switch (style) {
    case 'hang':
      return plus(w, [0, -BELL3.hang, 0])
    case 'goblet':
    case 'horns':
      return plus(w, [0, -0.07, 0]) // hands on the horns, the bell body just below them
    case 'stack': {
      const fore = d[hand === 'R' ? 'forearmR' : 'forearmL']
      return plus(w, times(fore, 0.07)) // resting on the back of the forearm, past the wrist
    }
    case 'rack': {
      // Tucked against the chest, the bell body on the outside of the forearm.
      const out = times(plus(j.shoulderL, times(j.shoulderR, -1)), hand === 'R' ? -0.5 : 0.5)
      const len = Math.hypot(...out) || 1
      return plus(w, plus(times(out, 0.08 / len), [0, -0.04, 0]))
    }
  }
}

/** The move at time t, standing on the floor with its anchor joint where it started. */
export function place3(m: Move, t: number): Placed {
  const s = sample(m, t)
  const raw = skeleton(s.pose)
  const anchor = swapJoint(m.anchor3 ?? 'pelvis', s.side)
  const first = skeleton(s.side ? mirror(m.frames[0].pose) : m.frames[0].pose)[anchor]
  const low = Math.min(...J3S.map((j) => raw[j][1] - RADIUS3[j]))
  const shift: V3 = [first[0] - raw[anchor][0], -low, first[2] - raw[anchor][2]]
  const joints = {} as Record<J3, V3>
  for (const j of J3S) joints[j] = plus(raw[j], shift)
  let bell: V3 | null = null
  let bellHand: Hand | null = null
  if (m.bell) {
    bellHand = swapHand(handAt(m, s.frame), s.side)
    bell = plus(bellCentre(m.bell.style, bellHand, raw, s.pose), shift)
  }
  return { joints, bell, bellHand, side: s.side, effort: s.effort, pose: s.pose }
}
