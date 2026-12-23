// Keyframed exercise animations: poses, timing and sides.
//
// Pitch angles are absolute, in degrees, measured from straight down and turning
// toward the front: 0 = down, 90 = forward, 180 = up, -90 (or 270) = backward.
// Poses are interpolated number by number, so author keyframes on the same side
// of ±180 to get the path you mean. "L" is the figure's left, "R" its right.
// pose3d.ts turns a pose into 3D directions; place3d.ts stands it on the floor.
import type { J3 } from './pose3d'

export interface Pose {
  torso: number // hip → shoulders
  head?: number // relative to the torso
  thighL: number
  shinL: number
  footL?: number // defaults to perpendicular to the shin
  thighR: number
  shinR: number
  footR?: number
  armL: number // shoulder → elbow
  forearmL: number
  armR: number
  forearmR: number
  armLs?: number // 0..1: upper-arm foreshortening when it points toward/away from the viewer
  armRs?: number
  // 3D only (see pose3d.ts). Whole-body angles; positive turns toward the figure's left.
  torsoRoll?: number // roll about the body's long axis (side plank, get-up)
  torsoSide?: number // lean the torso sideways
  twist?: number // upper body turned against the hips
  yaw?: number // the whole figure turned about vertical
  // How far a segment swings out of the side plane toward its own side (negative: across the body).
  thighLOut?: number
  shinLOut?: number
  footLOut?: number
  thighROut?: number
  shinROut?: number
  footROut?: number
  armLOut?: number
  forearmLOut?: number
  armROut?: number
  forearmROut?: number
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const out = {} as Record<string, number>
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof Pose>
  const fallback = (p: Pose, k: keyof Pose): number => {
    if (k === 'footL') return p.shinL + 90
    if (k === 'footR') return p.shinR + 90
    if (k === 'armLs' || k === 'armRs') return 1
    return 0 // head, sideways and whole-body angles
  }
  for (const k of keys) out[k] = lerp(a[k] ?? fallback(a, k), b[k] ?? fallback(b, k), t)
  return out as unknown as Pose
}

/**
 * The same poses with each angle moved by whole turns to within 180° of the one
 * before, so blending takes the short way round. For poses solved from goals
 * (ik3), whose angles come back in (-180, 180] and jump a turn at the seam.
 */
export function unwrap(poses: Pose[]): Pose[] {
  const out: Pose[] = []
  for (const p of poses) {
    const prev = out.at(-1) as Record<string, number> | undefined
    const q = { ...p } as Record<string, number>
    if (prev) for (const k of Object.keys(q)) if (k in prev) q[k] -= 360 * Math.round((q[k] - prev[k]) / 360)
    out.push(q as unknown as Pose)
  }
  return out
}

const swapKey = (k: string) => k.replace(/([LR])(s|Out)?$/, (_, side: string, rest = '') => (side === 'L' ? 'R' : 'L') + rest)
const SIGNED = new Set(['torsoRoll', 'torsoSide', 'twist', 'yaw'])

/** The same pose with near and far limbs swapped (the other side). */
export function mirror(p: Pose): Pose {
  const out = {} as Record<string, number>
  for (const [k, v] of Object.entries(p)) {
    if (SIGNED.has(k)) out[k] = -(v as number)
    else out[swapKey(k)] = v as number
  }
  return out as unknown as Pose
}

export type Hand = 'L' | 'R' | 'both'
export interface Frame {
  pose: Pose
  hold: number // ms resting in this pose
  move: number // ms moving to the next frame
  effort: number // 0..1: how hard the worked muscles are working here
  bellHand?: Hand // hand the bell to another hand from this frame on (hand-to-hand moves)
  bellStyle?: BellStyle // how the bell is held from this frame on (clean: swing, then rack)
  via?: Pose // pass through this pose halfway to the next frame, in one smooth curve
  linear?: boolean // move to the next frame at an even pace (for frames generated along an already eased path)
}

// hang: below the hand; swing: carried out along the forearm; goblet/horns: held at the chest by the
// horns; stack: on the back of the forearm, arm up; rack: resting against the chest on the forearm;
// bottomUp: upside down by the horns, the bell body above the hands (halo).
/** How the bell is held. 'floor': not held; it stays where the last hand let go of it. */
export type BellStyle = 'hang' | 'swing' | 'goblet' | 'stack' | 'rack' | 'horns' | 'bottomUp' | 'floor'
export interface Move {
  anchor3?: J3 // keeps its horizontal position (default the pelvis)
  grounded?: J3[] // touch the floor the whole time (checked in tests)
  planted?: J3[] // must not slide while the move plays (checked in tests)
  frames: Frame[]
  perSide?: boolean // swap sides after each cycle (or cyclesPerSide cycles)
  cyclesPerSide?: number
  bell?: { hand: Hand; style: BellStyle }
  /**
   * A box, bench or table: centre x (metres, + in front of the anchor), height,
   * depth front to back, width across (default 0.45). `on`: joints that rest on
   * its top in the first frame; the 3D view then fits the box under them.
   */
  box?: { x: number; h: number; w?: number; across?: number; on?: J3[] }
  wall?: { x: number } // a wall at x metres (negative: behind)
  camera?: { pitch?: number; dist?: number } // viewer hints: degrees above level, distance in figure heights
}

export function cycleMs(m: Move): number {
  return m.frames.reduce((t, f) => t + f.hold + f.move, 0)
}

/** From a to b through `via` at k = 0.5: a quadratic curve, so nothing stops halfway. */
function curve(a: Pose, via: Pose, b: Pose, k: number): Pose {
  const c = lerpPose(lerpPose(a, b, 0.5), via, 2)
  return lerpPose(lerpPose(a, c, k), lerpPose(c, b, k), k)
}

const ease = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2

/** The pose at time t (ms), looping; one-sided moves alternate sides each cycle. */
export function sample(m: Move, t: number): { pose: Pose; effort: number; side: 0 | 1; frame: number; blend: number } {
  const total = cycleMs(m)
  const side = (m.perSide ? Math.floor(t / (total * (m.cyclesPerSide ?? 1))) % 2 : 0) as 0 | 1
  let r = ((t % total) + total) % total
  let pose = m.frames[0].pose
  let effort = m.frames[0].effort
  let frame = 0
  let blend = 0 // 0 while holding frame `frame`, easing to 1 as it moves to the next
  for (let i = 0; i < m.frames.length; i++) {
    frame = i
    const f = m.frames[i]
    const next = m.frames[(i + 1) % m.frames.length]
    if (r < f.hold) {
      pose = f.pose
      effort = f.effort
      break
    }
    r -= f.hold
    if (r < f.move) {
      const k = f.linear ? r / f.move : ease(r / f.move)
      pose = f.via ? curve(f.pose, f.via, next.pose, k) : lerpPose(f.pose, next.pose, k)
      effort = lerp(f.effort, next.effort, k)
      blend = k
      break
    }
    r -= f.move
  }
  return { pose: side ? mirror(pose) : pose, effort, side, frame, blend }
}

/** When the hardest pose begins: the still frame shown when motion is reduced. */
export function peakTime(m: Move): number {
  let t = 0
  let best = { t: 0, effort: -1 }
  for (const f of m.frames) {
    if (f.effort > best.effort) best = { t, effort: f.effort }
    t += f.hold + f.move
  }
  return best.t
}

/**
 * The poses that tell the move in pictures, in order: where it rests on the
 * first side (at most four, evenly picked), or where it turns if it never
 * rests. The start always comes first and the hardest pose is always there.
 */
export function keyTimes(m: Move, max = 4): number[] {
  const all: { t: number; hold: number; effort: number; key: string }[] = []
  let t = 0
  for (const f of m.frames) {
    all.push({ t: t + Math.min(f.hold, 1), hold: f.hold, effort: f.effort, key: JSON.stringify(f.pose) })
    t += f.hold + f.move
  }
  const peak = all.reduce((a, b) => (b.effort > a.effort ? b : a))
  let keys = all.filter((k, i) => i === 0 || k.hold > 0 || k === peak)
  if (keys.length < 2 && all.length > 1) keys = all
  keys = keys.filter((k, i) => keys.findIndex((o) => o.key === k.key) === i)
  if (keys.length > max) keys = Array.from({ length: max }, (_, i) => keys[Math.round((i * (keys.length - 1)) / (max - 1))])
  if (!keys.some((k) => k.effort === peak.effort)) {
    const near = keys.slice(1).reduce((a, b) => (Math.abs(b.t - peak.t) < Math.abs(a.t - peak.t) ? b : a))
    keys[keys.indexOf(near)] = peak
  }
  return keys.sort((a, b) => a.t - b.t).map((k) => k.t)
}
