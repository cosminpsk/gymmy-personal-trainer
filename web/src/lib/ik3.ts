// Poses from world-space goals: put the pelvis somewhere, orient the body, and
// say where each hand and ankle should be; reach() works out the rig angles.
// Used for moves where hands and feet stay planted while the body travels
// (the get-ups): author positions, and the planted joints stay put exactly.
import { FOOT_TILT, rotate, SEG_LEN, skeleton, type V3 } from './pose3d'
import type { Pose } from './rig'

/** Where a hand or ankle goes (world), and which way its elbow or knee should bend. */
export interface LimbGoal {
  to: V3
  pole: V3
}

export interface BodyGoal {
  pelvis: V3
  torso: number
  torsoSide?: number
  twist?: number
  roll?: number
  yaw?: number
  head?: number
  ankleL: LimbGoal
  ankleR: LimbGoal
  wristL: LimbGoal
  wristR: LimbGoal
  /** World direction of each foot's ankle-to-ball line. */
  toeL: V3
  toeR: V3
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: V3): V3 => scale(a, 1 / (Math.hypot(...a) || 1))
const deg = (r: number) => (r * 180) / Math.PI
const Y: V3 = [0, 1, 0]

/** A flat foot's toe line for a heading (world, horizontal): forward and down at FOOT_TILT. */
export function flatToe(heading: V3): V3 {
  const h = unit([heading[0], 0, heading[2]])
  const t = (FOOT_TILT * Math.PI) / 180
  return [h[0] * Math.cos(t), -Math.sin(t), h[2] * Math.cos(t)]
}

/** The elbow or knee for a two-bone limb from root to target, bending toward pole. */
function joint(root: V3, target: V3, l1: number, l2: number, pole: V3): V3 {
  const d = sub(target, root)
  const dist = Math.min(Math.hypot(...d), l1 + l2 - 1e-6)
  const u = unit(d)
  const v = unit(sub(pole, scale(u, dot(pole, u))))
  const cos = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)
  const a = Math.acos(Math.max(-1, Math.min(1, cos)))
  return add(root, add(scale(u, l1 * Math.cos(a)), scale(v, l1 * Math.sin(a))))
}

/** The whole-body turns that sit between rig angles and world directions. */
type Turn = { yaw?: number; roll?: number; twist?: number }

/** The axis pose3d rolls and twists about: the torso before roll and yaw. */
function torsoAxisOf(torso: number, lean: number): V3 {
  const t = (torso * Math.PI) / 180
  return rotate([Math.sin(t), -Math.cos(t), 0], [1, 0, 0], -lean)
}

/** Sets an arm's or leg's two segments so its end reaches goal.to (pelvis at the origin). */
function solveLimb(p: Record<string, number>, s: ReturnType<typeof skeleton>, name: 'L' | 'R', leg: boolean, goal: LimbGoal, turn: Turn, axis: V3) {
  const side = name === 'L' ? -1 : 1
  const root = leg ? s[`hip${name}`] : s[`shoulder${name}`]
  const [l1, l2] = leg ? [SEG_LEN.thigh, SEG_LEN.shin] : [SEG_LEN.upper, SEG_LEN.fore]
  const mid = joint(root, goal.to, l1, l2, goal.pole)
  const end = add(mid, scale(unit(sub(goal.to, mid)), l2))
  const [a1, o1] = angles(sub(mid, root), side, turn, axis, !leg)
  const [a2, o2] = angles(sub(end, mid), side, turn, axis, !leg)
  const [k1, k2] = leg ? ['thigh', 'shin'] : ['arm', 'forearm']
  p[k1 + name] = a1
  p[k1 + name + 'Out'] = o1
  p[k2 + name] = a2
  p[k2 + name + 'Out'] = o2
}

/** The pose with its hands moved to the goals (relative to the pelvis); the body is left as it is. */
export function armsReach(pose: Pose, goals: { wristL?: LimbGoal; wristR?: LimbGoal }): Pose {
  const s = skeleton(pose)
  const p = { ...pose } as unknown as Record<string, number>
  const turn: Turn = { yaw: pose.yaw, roll: pose.torsoRoll, twist: pose.twist }
  const axis = torsoAxisOf(pose.torso, pose.torsoSide ?? 0)
  if (goals.wristL) solveLimb(p, s, 'L', false, goals.wristL, turn, axis)
  if (goals.wristR) solveLimb(p, s, 'R', false, goals.wristR, turn, axis)
  return p as unknown as Pose
}

/** The rig angles (pitch, out) that make a segment point along world direction w. */
function angles(w: V3, side: -1 | 1, g: Turn, torsoAxis: V3, arm: boolean): [number, number] {
  let v = rotate(unit(w), Y, -(g.yaw ?? 0))
  v = rotate(v, torsoAxis, -(g.roll ?? 0))
  if (arm) v = rotate(v, torsoAxis, -(g.twist ?? 0))
  const o = deg(Math.asin(Math.max(-1, Math.min(1, side * v[2]))))
  const a = deg(Math.atan2(v[0], -v[1]))
  return [a, o]
}

export function reach(g: BodyGoal): Pose {
  // The body alone, to find where hips and shoulders sit.
  const body: Pose = {
    torso: g.torso, torsoSide: g.torsoSide ?? 0, twist: g.twist ?? 0, torsoRoll: g.roll ?? 0, yaw: g.yaw ?? 0, head: g.head ?? 0,
    thighL: 0, shinL: 0, thighR: 0, shinR: 0, armL: 0, forearmL: 0, armR: 0, forearmR: 0,
  }
  const s = skeleton(body)
  const axis = torsoAxisOf(g.torso, g.torsoSide ?? 0)
  const p = { ...body } as Record<string, number>
  const rel = (l: LimbGoal): LimbGoal => ({ to: sub(l.to, g.pelvis), pole: l.pole })
  solveLimb(p, s, 'L', true, rel(g.ankleL), g, axis)
  solveLimb(p, s, 'R', true, rel(g.ankleR), g, axis)
  solveLimb(p, s, 'L', false, rel(g.wristL), g, axis)
  solveLimb(p, s, 'R', false, rel(g.wristR), g, axis)
  for (const name of ['L', 'R'] as const) {
    const [a, o] = angles(g[`toe${name}`], name === 'L' ? -1 : 1, g, axis, false)
    p['foot' + name] = a + FOOT_TILT
    p['foot' + name + 'Out'] = o
  }
  return p as unknown as Pose
}
