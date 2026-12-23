// Stands a move's stick skeleton on the floor at a moment in time, and puts
// the kettlebell where the hands hold it. Metres; y is up, the floor is y = 0.
import { J3S, RADIUS3, segmentDirs, skeleton, type J3, type V3 } from './pose3d'
import { cycleMs, mirror, sample, type BellStyle, type Hand, type Move, type Pose } from './rig'

/** Kettlebell size: body radius and how far the body hangs below the gripping wrist. */
export const BELL3 = { r: 0.105, hang: 0.17 }

export interface Placed {
  joints: Record<J3, V3>
  bell: V3 | null
  bellHand: Hand | null
  side: 0 | 1
  effort: number
  pose: Pose
  frame: number // the frame being held or left
  blend: number // 0..1 on the way to the next frame
}

export const swapHand = (h: Hand, side: 0 | 1): Hand => (side && h !== 'both' ? (h === 'L' ? 'R' : 'L') : h)
const swapJoint = (j: J3, side: 0 | 1): J3 => (side ? (j.replace(/[LR]$/, (s) => (s === 'L' ? 'R' : 'L')) as J3) : j)
const plus = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const times = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]

/** A frame's bell setting: the nearest earlier frame (wrapping) that says, else the move's own. */
function bellAt<K extends 'bellHand' | 'bellStyle'>(m: Move, i: number, key: K, fallback: NonNullable<Move['frames'][number][K]>) {
  const n = m.frames.length
  for (let k = 0; k < n; k++) {
    const v = m.frames[(((i - k) % n) + n) % n][key]
    if (v) return v as NonNullable<Move['frames'][number][K]>
  }
  return fallback
}
export const handAt = (m: Move, i: number): Hand => bellAt(m, i, 'bellHand', m.bell!.hand)
export const styleAt = (m: Move, i: number): BellStyle => bellAt(m, i, 'bellStyle', m.bell!.style)

/**
 * The time of the last keyframe at or before t where a hand holds the bell (its
 * style is not 'floor'): where a bell on the floor was let go. Counts back
 * through cycles and sides, so one side picks the bell up where the other left it.
 */
export function letGoTime(m: Move, t: number): number {
  const n = m.frames.length
  const cycle = cycleMs(m)
  const cycles = (m.cyclesPerSide ?? 1) * (m.perSide ? 2 : 1)
  const starts: number[] = []
  for (let i = 0, at = 0; i < n; at += m.frames[i].hold + m.frames[i].move, i++) starts.push(at)
  const c0 = Math.floor(t / cycle)
  for (let c = c0; c > c0 - cycles - 1; c--) {
    for (let i = n - 1; i >= 0; i--) {
      const at = c * cycle + starts[i]
      if (at <= t && styleAt(m, i) !== 'floor') return at < 0 ? at + cycle * cycles : at // before 0: the same moment one loop later
    }
  }
  return 0
}

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V3): V3 => times(a, 1 / (Math.hypot(...a) || 1))

/** How far past the wrist the handle lies in the palm. */
export const PALM = 0.07
/**
 * A bell held in one hand with the forearm up: from the wrist to the bell's
 * middle, in metres. The handle lies across the palm and the bell hangs over
 * the back of the hand onto the forearm: racked, on its outer side; pressed,
 * on the side away from where the palm faces. Works in any right-handed frame.
 */
export function onForearm(style: 'rack' | 'stack', hand: Hand, fore: V3, shoulderLeft: V3, torso: V3): V3 {
  const right = times(unit(shoulderLeft), -1)
  const front = unit(cross(torso, right))
  const side = hand === 'R' ? right : times(right, -1)
  const toward = style === 'rack' ? plus(side, times(front, 0.2)) : plus(plus(cross(right, fore), times(front, -0.3)), times(side, 0.35))
  const n = toward[0] * fore[0] + toward[1] * fore[1] + toward[2] * fore[2]
  const back = unit(plus(toward, times(fore, -n))) // square to the forearm
  return plus(times(fore, -0.045), times(back, 0.12))
}

/** Where the bell's body sits for a style, given the posed (unplaced) skeleton. */
export function bellCentre(style: Exclude<BellStyle, 'floor'>, hand: Hand, j: Record<J3, V3>, pose: Pose): V3 {
  const both = hand === 'both'
  const w: V3 = both ? times(plus(j.wristL, j.wristR), 0.5) : j[hand === 'L' ? 'wristL' : 'wristR']
  const d = segmentDirs(pose)
  switch (style) {
    case 'hang':
      return plus(w, [0, -BELL3.hang, 0])
    case 'swing': {
      const f = both ? times(plus(d.forearmL, d.forearmR), 0.5) : d[hand === 'L' ? 'forearmL' : 'forearmR']
      const n = Math.hypot(...f) || 1
      return plus(w, times(f, BELL3.hang / n))
    }
    case 'goblet':
    case 'horns':
      return plus(w, [0, -0.07, 0]) // hands on the horns, the bell body just below them
    case 'bottomUp':
      return plus(w, [0, 0.07, 0]) // upside down: the bell body just above the hands
    case 'stack':
    case 'rack': {
      if (both) return plus(w, times(d.forearmL, 0.07)) // held up by the horns
      const left = plus(j.shoulderL, times(j.shoulderR, -1))
      return plus(w, onForearm(style, hand, d[hand === 'R' ? 'forearmR' : 'forearmL'], left, d.torso))
    }
  }
}

/** The move at time t, standing on the floor with its anchor joint where it started. */
export function place3(m: Move, t: number): Placed {
  const p = placeBody(m, t)
  if (!m.bell) return p
  const next = (p.frame + 1) % m.frames.length
  const [s0, s1] = [styleAt(m, p.frame), styleAt(m, next)]
  if (s0 === 'floor' || (s1 === 'floor' && p.blend > 0)) {
    // Lying where it was let go; the hand is moving away or not there yet.
    return { ...p, bell: placeBody(m, letGoTime(m, t)).bell, bellHand: null }
  }
  return p
}

/** The body at time t, and the bell in hand as each frame holds it. */
function placeBody(m: Move, t: number): Placed {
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
    // Blend between this frame's grip and the next one's while moving between them.
    const next = (s.frame + 1) % m.frames.length
    const h0 = swapHand(handAt(m, s.frame), s.side)
    const h1 = swapHand(handAt(m, next), s.side)
    const [s0, s1] = [styleAt(m, s.frame), styleAt(m, next)]
    const a = bellCentre(s0 === 'floor' ? 'hang' : s0, h0, raw, s.pose)
    const b = s.blend > 0 && s1 !== 'floor' ? bellCentre(s1, h1, raw, s.pose) : a
    bell = plus(plus(times(a, 1 - s.blend), times(b, s.blend)), shift)
    bellHand = s.blend > 0.5 ? h1 : h0
  }
  return { joints, bell, bellHand, side: s.side, effort: s.effort, pose: s.pose, frame: s.frame, blend: s.blend }
}
