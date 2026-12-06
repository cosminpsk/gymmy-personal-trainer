// Turns a keyframe pose (rig.ts angles) into 3D directions and a stick skeleton.
//
// Body frame: x forward, y up, z the figure's right (so its left is -z).
// Pitch angles keep the 2D convention (0 = down, 90 = forward, 180 = up), and
// each limb can swing out of the side plane toward its own side by <seg>Out.
// Then, in order: the upper body twists about the torso, the whole body rolls
// about the torso and finally yaws about vertical. Positive twist, roll and
// yaw all turn toward the figure's left.
import type { Pose } from './rig'

export type V3 = [number, number, number]
export type Seg =
  | 'torso' | 'neck'
  | 'thighL' | 'shinL' | 'footL' | 'heelL' | 'thighR' | 'shinR' | 'footR' | 'heelR'
  | 'armL' | 'forearmL' | 'armR' | 'forearmR'
export type J3 =
  | 'pelvis' | 'hipL' | 'hipR' | 'chest' | 'shoulderL' | 'shoulderR' | 'head'
  | 'kneeL' | 'ankleL' | 'heelL' | 'toeL' | 'kneeR' | 'ankleR' | 'heelR' | 'toeR'
  | 'elbowL' | 'wristL' | 'elbowR' | 'wristR'

export const J3S: J3[] = [
  'pelvis', 'hipL', 'hipR', 'chest', 'shoulderL', 'shoulderR', 'head',
  'kneeL', 'ankleL', 'heelL', 'toeL', 'kneeR', 'ankleR', 'heelR', 'toeR', 'elbowL', 'wristL', 'elbowR', 'wristR',
]

/** Segment lengths in metres for a 1.75 m figure. */
export const SEG_LEN = { torso: 0.5, neck: 0.2, thigh: 0.44, shin: 0.43, foot: 0.14, upper: 0.29, fore: 0.27, hipHalf: 0.1, shoulderHalf: 0.18 }
/** How far the ankle-to-ball line drops below the foot's pitch: a flat foot's ankle sits above the floor. */
export const FOOT_TILT = 45
/** The heel hangs below and a little behind the ankle: this far round from the foot's pitch, and this long. */
export const HEEL = { turn: 110, len: 0.07 }

/** How far each joint's surface reaches past its centre, in metres. */
export const RADIUS3: Record<J3, number> = {
  pelvis: 0.11, hipL: 0.09, hipR: 0.09, chest: 0.12, shoulderL: 0.06, shoulderR: 0.06, head: 0.11,
  kneeL: 0.06, kneeR: 0.06, ankleL: 0.05, ankleR: 0.05, heelL: 0.03, heelR: 0.03, toeL: 0.015, toeR: 0.015,
  elbowL: 0.045, elbowR: 0.045, wristL: 0.04, wristR: 0.04,
}

const rad = (d: number) => (d * Math.PI) / 180
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]

/** Rotates v about a unit axis by deg degrees (right-handed). */
export function rotate(v: V3, axis: V3, deg: number): V3 {
  if (!deg) return v
  const t = rad(deg), c = Math.cos(t), s = Math.sin(t)
  const [x, y, z] = axis
  const dot = x * v[0] + y * v[1] + z * v[2]
  const cross: V3 = [y * v[2] - z * v[1], z * v[0] - x * v[2], x * v[1] - y * v[0]]
  return [
    v[0] * c + cross[0] * s + x * dot * (1 - c),
    v[1] * c + cross[1] * s + y * dot * (1 - c),
    v[2] * c + cross[2] * s + z * dot * (1 - c),
  ]
}

const X: V3 = [1, 0, 0]
const Y: V3 = [0, 1, 0]

/** Pitch a in the side plane, then out o toward side (-1 left, +1 right). */
const limb = (a: number, o: number, side: -1 | 1): V3 => [
  Math.sin(rad(a)) * Math.cos(rad(o)),
  -Math.cos(rad(a)) * Math.cos(rad(o)),
  side * Math.sin(rad(o)),
]

interface Frame3 {
  dirs: Record<Seg, V3>
  hipOff: V3 // pelvis → left hip
  shoulderOff: V3 // chest → left shoulder
}

function frame(p: Pose): Frame3 {
  const lean = p.torsoSide ?? 0
  const sideways = (v: V3) => rotate(v, X, -lean) // positive lean tips the top toward -z (left)
  const torso = sideways(limb(p.torso, 0, 1))
  const neck = sideways(limb(p.torso + (p.head ?? 0), 0, 1))
  const L = -1, R = 1
  const dirs: Record<Seg, V3> = {
    torso,
    neck,
    thighL: limb(p.thighL, p.thighLOut ?? 0, L),
    shinL: limb(p.shinL, p.shinLOut ?? 0, L),
    footL: limb((p.footL ?? p.shinL + 90) - FOOT_TILT, p.footLOut ?? 0, L),
    heelL: limb((p.footL ?? p.shinL + 90) - HEEL.turn, p.footLOut ?? 0, L),
    thighR: limb(p.thighR, p.thighROut ?? 0, R),
    shinR: limb(p.shinR, p.shinROut ?? 0, R),
    footR: limb((p.footR ?? p.shinR + 90) - FOOT_TILT, p.footROut ?? 0, R),
    heelR: limb((p.footR ?? p.shinR + 90) - HEEL.turn, p.footROut ?? 0, R),
    armL: limb(p.armL, p.armLOut ?? 0, L),
    forearmL: limb(p.forearmL, p.forearmLOut ?? 0, L),
    armR: limb(p.armR, p.armROut ?? 0, R),
    forearmR: limb(p.forearmR, p.forearmROut ?? 0, R),
  }
  let hipOff: V3 = [0, 0, -SEG_LEN.hipHalf]
  let shoulderOff: V3 = sideways([0, 0, -SEG_LEN.shoulderHalf])

  const upper: Seg[] = ['armL', 'forearmL', 'armR', 'forearmR']
  const tw = p.twist ?? 0
  for (const s of upper) dirs[s] = rotate(dirs[s], torso, tw)
  shoulderOff = rotate(shoulderOff, torso, tw)

  const all = Object.keys(dirs) as Seg[]
  const roll = p.torsoRoll ?? 0
  const yaw = p.yaw ?? 0
  for (const s of all) dirs[s] = rotate(rotate(dirs[s], torso, roll), Y, yaw)
  hipOff = rotate(rotate(hipOff, torso, roll), Y, yaw)
  shoulderOff = rotate(rotate(shoulderOff, torso, roll), Y, yaw)
  return { dirs, hipOff, shoulderOff }
}

/** Unit direction of every body segment. */
export function segmentDirs(p: Pose): Record<Seg, V3> {
  return frame(p).dirs
}

/** Joint centres in metres with the pelvis at the origin. */
export function skeleton(p: Pose): Record<J3, V3> {
  const { dirs: d, hipOff, shoulderOff } = frame(p)
  const pelvis: V3 = [0, 0, 0]
  const chest = scale(d.torso, SEG_LEN.torso)
  const head = add(chest, scale(d.neck, SEG_LEN.neck))
  const hipL = hipOff
  const hipR = scale(hipOff, -1)
  const shoulderL = add(chest, shoulderOff)
  const shoulderR = add(chest, scale(shoulderOff, -1))
  const leg = (hip: V3, thigh: V3, shin: V3, foot: V3, heel: V3) => {
    const knee = add(hip, scale(thigh, SEG_LEN.thigh))
    const ankle = add(knee, scale(shin, SEG_LEN.shin))
    return [knee, ankle, add(ankle, scale(heel, HEEL.len)), add(ankle, scale(foot, SEG_LEN.foot))]
  }
  const arm = (sh: V3, upper: V3, fore: V3) => {
    const elbow = add(sh, scale(upper, SEG_LEN.upper))
    return [elbow, add(elbow, scale(fore, SEG_LEN.fore))]
  }
  const [kneeL, ankleL, heelL, toeL] = leg(hipL, d.thighL, d.shinL, d.footL, d.heelL)
  const [kneeR, ankleR, heelR, toeR] = leg(hipR, d.thighR, d.shinR, d.footR, d.heelR)
  const [elbowL, wristL] = arm(shoulderL, d.armL, d.forearmL)
  const [elbowR, wristR] = arm(shoulderR, d.armR, d.forearmR)
  return { pelvis, hipL, hipR, chest, shoulderL, shoulderR, head, kneeL, ankleL, heelL, toeL, kneeR, ankleR, heelR, toeR, elbowL, wristL, elbowR, wristR }
}

/** Unit vectors along the hip and shoulder lines, pointing to the figure's left. */
export function bodyAxes(p: Pose): { hipLeft: V3; shoulderLeft: V3 } {
  const { hipOff, shoulderOff } = frame(p)
  return { hipLeft: scale(hipOff, 1 / SEG_LEN.hipHalf), shoulderLeft: scale(shoulderOff, 1 / SEG_LEN.shoulderHalf) }
}
