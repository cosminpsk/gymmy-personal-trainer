// A side-view jointed figure for exercise animations.
//
// Angles are absolute, in degrees, measured from straight down and turning
// toward the front: 0 = down, 90 = forward (the figure faces right),
// 180 = up, -90 (or 270) = backward. Poses are interpolated number by number,
// so author keyframes on the same side of ±180 to get the path you mean.
// "L" is the near side (drawn in front), "R" the far side.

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

export const JOINTS = [
  'hip', 'shoulder', 'head', 'kneeL', 'ankleL', 'toeL', 'kneeR', 'ankleR', 'toeR', 'elbowL', 'wristL', 'elbowR', 'wristR',
] as const
export type Joint = (typeof JOINTS)[number]
export type Pt = { x: number; y: number }
export type Points = Record<Joint, Pt>

export const LEN = { torso: 52, neck: 17, thigh: 44, shin: 42, foot: 15, upper: 31, fore: 31 }
// Half the drawn thickness at each joint: how far its outline reaches past the centre.
export const RADIUS: Record<Joint, number> = {
  hip: 10, shoulder: 8, head: 10, kneeL: 6.5, kneeR: 6.5, ankleL: 5, ankleR: 5, toeL: 3, toeR: 3,
  elbowL: 5, elbowR: 5, wristL: 4, wristR: 4,
}
export const VIEW = { w: 240, h: 200 }
export const FLOOR = 190

const rad = (d: number) => (d * Math.PI) / 180
const seg = (from: Pt, angle: number, len: number): Pt => ({
  x: from.x + Math.sin(rad(angle)) * len,
  y: from.y + Math.cos(rad(angle)) * len,
})

/** Joint positions with the hip at the origin. */
export function solve(p: Pose): Points {
  const hip = { x: 0, y: 0 }
  const shoulder = seg(hip, p.torso, LEN.torso)
  const head = seg(shoulder, p.torso + (p.head ?? 0), LEN.neck)
  const leg = (thigh: number, shin: number, foot?: number) => {
    const knee = seg(hip, thigh, LEN.thigh)
    const ankle = seg(knee, shin, LEN.shin)
    return [knee, ankle, seg(ankle, foot ?? shin + 90, LEN.foot)]
  }
  const arm = (upper: number, fore: number, s = 1) => {
    const elbow = seg(shoulder, upper, LEN.upper * s)
    return [elbow, seg(elbow, fore, LEN.fore)]
  }
  const [kneeL, ankleL, toeL] = leg(p.thighL, p.shinL, p.footL)
  const [kneeR, ankleR, toeR] = leg(p.thighR, p.shinR, p.footR)
  const [elbowL, wristL] = arm(p.armL, p.forearmL, p.armLs)
  const [elbowR, wristR] = arm(p.armR, p.forearmR, p.armRs)
  return { hip, shoulder, head, kneeL, ankleL, toeL, kneeR, ankleR, toeR, elbowL, wristL, elbowR, wristR }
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

export interface Frame {
  pose: Pose
  hold: number // ms resting in this pose
  move: number // ms moving to the next frame
  effort: number // 0..1: how hard the worked muscles are working here
}

export type BellStyle = 'hang' | 'goblet' | 'stack'
export interface Move {
  anchor: Joint // stays fixed on the floor (feet for standing moves)
  anchorX?: number // where the anchor sits horizontally (default centre)
  grounded?: Joint[] // must stay on the floor the whole time (checked in tests)
  frames: Frame[]
  perSide?: boolean // swap sides after each cycle (or cyclesPerSide cycles)
  cyclesPerSide?: number
  floor?: 'anchor' | 'lowest' // 'lowest': anchor sets x only; the lowest point rests on the floor
  bell?: { hand: 'L' | 'R' | 'both'; style: BellStyle }
  box?: { x: number; w: number; h: number } // a box/chair behind, in view coordinates
}

export function cycleMs(m: Move): number {
  return m.frames.reduce((t, f) => t + f.hold + f.move, 0)
}

const ease = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2

/** The pose at time t (ms), looping; one-sided moves alternate sides each cycle. */
export function sample(m: Move, t: number): { pose: Pose; effort: number; side: 0 | 1 } {
  const total = cycleMs(m)
  const side = (m.perSide ? Math.floor(t / (total * (m.cyclesPerSide ?? 1))) % 2 : 0) as 0 | 1
  let r = ((t % total) + total) % total
  let pose = m.frames[0].pose
  let effort = m.frames[0].effort
  for (let i = 0; i < m.frames.length; i++) {
    const f = m.frames[i]
    const next = m.frames[(i + 1) % m.frames.length]
    if (r < f.hold) {
      pose = f.pose
      effort = f.effort
      break
    }
    r -= f.hold
    if (r < f.move) {
      const k = ease(r / f.move)
      pose = lerpPose(f.pose, next.pose, k)
      effort = lerp(f.effort, next.effort, k)
      break
    }
    r -= f.move
  }
  return { pose: side ? mirror(pose) : pose, effort, side }
}

export const sideJoint = (j: Joint, side: 0 | 1): Joint => (side ? (swapKey(j) as Joint) : j)

/** Joint positions in view coordinates, with the move's anchor resting on the floor. */
export function place(m: Move, pose: Pose, side: 0 | 1 = 0): Points {
  const pts = solve(pose)
  const anchor = sideJoint(m.anchor, side)
  const dx = (m.anchorX ?? VIEW.w / 2) - pts[anchor].x
  const dy =
    m.floor === 'lowest'
      ? FLOOR - Math.max(...JOINTS.map((j) => pts[j].y + RADIUS[j]))
      : FLOOR - RADIUS[anchor] - pts[anchor].y
  const out = {} as Points
  for (const j of JOINTS) out[j] = { x: pts[j].x + dx, y: pts[j].y + dy }
  return out
}

export const BELL_R = 10

/** Where the kettlebell's body is drawn. */
export function bellAt(m: Move, pts: Points, side: 0 | 1 = 0): Pt | null {
  if (!m.bell) return null
  const hand = m.bell.hand === 'both' ? null : sideJoint(`wrist${m.bell.hand}` as Joint, side)
  const w = hand ? pts[hand] : { x: (pts.wristL.x + pts.wristR.x) / 2, y: (pts.wristL.y + pts.wristR.y) / 2 }
  switch (m.bell.style) {
    case 'hang':
      return { x: w.x, y: w.y + 13 }
    case 'goblet':
      return { x: w.x + 4, y: w.y - 3 }
    case 'stack': {
      const e = hand ? pts[hand === 'wristL' ? 'elbowL' : 'elbowR'] : pts.elbowL
      const len = Math.hypot(w.x - e.x, w.y - e.y) || 1
      return { x: w.x + ((w.x - e.x) / len) * 9, y: w.y + ((w.y - e.y) / len) * 9 }
    }
  }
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
