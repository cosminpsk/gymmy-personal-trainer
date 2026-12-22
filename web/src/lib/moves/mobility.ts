// Mobility and conditioning: halo, around-the-world, arm circles, T-spine
// rotation, step jack and mountain climber. Angles: rig.ts; hand paths are
// placed with ik3.armsReach (metres from the pelvis: x forward, y up, z right).
import { armsReach, type LimbGoal } from '../ik3'
import type { V3 } from '../pose3d'
import { unwrap, type Frame, type Hand, type Move, type Pose } from '../rig'
import { plank, stand } from './base'

const rad = (d: number) => (d * Math.PI) / 180
const around = (n: number) => Array.from({ length: n }, (_, i) => (360 * i) / n)

// Halo: hands on the horns circle the head at neck height, the bell upside down
// above them; elbows forward and down in front, then up and out either side of
// the face while the bell is behind the head (not folded in across it). The far
// arm's elbow stays forward until the bell is behind, so its forearm crosses in
// front of the throat rather than through the head.
function haloPose(deg: number): Pose {
  const t = rad(deg)
  const c: V3 = [0.02 + 0.27 * Math.cos(t), 0.54 - 0.06 * Math.cos(t), 0.27 * Math.sin(t)]
  const behind = (1 - Math.cos(t)) / 2
  const front = 1 - behind
  const hand = (dz: number, side: -1 | 1): LimbGoal => {
    const far = Math.max(0, -side * Math.sin(t)) * behind // the bell is on the other side, toward the back
    return { to: [c[0], c[1], c[2] + dz], pole: [front + 0.3 * behind + 4 * far, -1.2 * front + behind, side * behind] }
  }
  return armsReach(stand, { wristL: hand(-0.04, -1), wristR: hand(0.04, 1) })
}
// Solved at many points round the circle: blending the arm angles between
// distant points would cut the corner (or pull the hands apart).
const HALO_STEPS = 24
const haloFrames: Frame[] = unwrap(around(HALO_STEPS).map(haloPose))
  .map((pose) => ({ pose, hold: 0, move: 2560 / HALO_STEPS, effort: 0.7, linear: true }))

// Around the world: the bell travels round the waist, passed from the left hand
// to the right in front and back again behind. Each entry: angle, then the
// left and right hands (x, z at waist height), then who holds the bell.
const WORLD: [number, [number, number], [number, number], Hand][] = [
  [0, [0.27, -0.03], [0.27, 0.03], 'L'],
  [45, [0.05, -0.27], [0.19, 0.21], 'R'],
  [90, [-0.15, -0.22], [0, 0.3], 'R'],
  [135, [-0.22, -0.1], [-0.19, 0.21], 'R'],
  [180, [-0.25, -0.03], [-0.25, 0.03], 'R'],
  [225, [-0.19, -0.21], [-0.05, 0.27], 'L'],
  [270, [0, -0.3], [0.15, 0.22], 'L'],
  [315, [0.19, -0.21], [0.22, 0.1], 'L'],
]
function worldFrame([, l, r, holder]: (typeof WORLD)[number]): Frame {
  const hand = ([x, z]: [number, number]): LimbGoal => ({ to: [x, 0.02, z], pole: [x, -0.3, z] })
  return { pose: armsReach(stand, { wristL: hand(l), wristR: hand(r) }), hold: 0, move: 330, effort: 0.6, linear: true, bellHand: holder }
}

// Arm circles: arms out to the sides, the hands tracing small circles (pitch
// goes round while the arm stays out at 78°): two rounds forward, two back.
const circlePitches = [0, 90, 180, 270, 360, 450, 540, 630, 720, 630, 540, 450, 360, 270, 180, 90]
const circleFrame = (a: number): Frame => ({
  pose: { ...stand, armL: a, armR: a, forearmL: a, forearmR: a, armLOut: 78, armROut: 78, forearmLOut: 78, forearmROut: 78 },
  hold: 0, move: 260, effort: 0.5, linear: true,
})

// T-spine rotation: lying on the left side, hips and knees bent to 90°, arms
// out in front; the top arm opens like a book as the chest turns to the ceiling.
const sideLying: Pose = {
  ...stand, torso: 90, torsoRoll: -90, torsoSide: -12,
  thighL: 0, shinL: -90, footL: 0, thighR: 0, shinR: -90, footR: 0,
  thighLOut: 8, thighROut: -8, // knees down to the floor
}
const bottomHand: LimbGoal = { to: [0.5, -0.2, 0.55], pole: [0, 1, 0] }
const closed = armsReach(sideLying, { wristL: bottomHand, wristR: { to: [0.5, -0.12, 0.55], pole: [0, 1, 0] } })
const halfway = armsReach({ ...sideLying, twist: -35, head: -5 }, { wristL: bottomHand, wristR: { to: [0.5, 0.45, 0.05], pole: [0, 1, 0] } })
const opened = armsReach({ ...sideLying, twist: -70, head: -10 }, { wristL: bottomHand, wristR: { to: [0.5, -0.05, -0.5], pole: [0, 1, 0] } })

// Mountain climber: high plank, hands planted; one knee drives toward the chest.
const climb = plank(108.8, 4.8, 5.4, 3.3, 7)
const kneeIn = (s: 'L' | 'R'): Partial<Pose> => ({ [`thigh${s}`]: 60, [`shin${s}`]: -95, [`foot${s}`]: -20 })
// Halfway through the switch, both feet off the floor: the tucked leg (s) heading
// back, the other coming in, knees bent and hips up a little so knees and toes clear the floor.
const switching = (s: 'L' | 'R'): Partial<Pose> => {
  const o = s === 'L' ? 'R' : 'L'
  return { [`thigh${s}`]: -10, [`shin${s}`]: -100, [`foot${s}`]: -30, [`thigh${o}`]: -60, [`shin${o}`]: -120, [`foot${o}`]: -40 }
}

export const MOBILITY: Record<string, Move> = {
  // Circle the upside-down bell slowly around the head, close to the neck; the other way on the second side.
  halo: {
    anchor3: 'heelL',
    grounded: ['heelL', 'heelR', 'toeL', 'toeR'],
    planted: ['heelL', 'heelR', 'toeL', 'toeR'],
    perSide: true,
    cyclesPerSide: 2,
    bell: { hand: 'both', style: 'bottomUp' },
    frames: haloFrames,
  },

  // Pass the bell hand to hand around the waist; hips still, body tall; the other way on the second side.
  'around-the-world': {
    anchor3: 'heelL',
    grounded: ['heelL', 'heelR', 'toeL', 'toeR'],
    planted: ['heelL', 'heelR', 'toeL', 'toeR'],
    perSide: true,
    cyclesPerSide: 2,
    bell: { hand: 'L', style: 'hang' },
    frames: WORLD.map(worldFrame),
  },

  // Arms out at shoulder height; slow circles forward, then backward.
  'arm-circles': {
    anchor3: 'heelL',
    grounded: ['heelL', 'heelR', 'toeL', 'toeR'],
    planted: ['heelL', 'heelR', 'toeL', 'toeR'],
    frames: circlePitches.map(circleFrame),
  },

  // Open the top arm like a book, chest to the ceiling, eyes following the hand; knees stay together.
  't-spine-rotation': {
    anchor3: 'kneeL',
    perSide: true,
    // The knees stay down. (The stick hip joint sits ~5 cm off the floor lying
    // on the side, the bottom shoulder lifts a little as the chest turns, as it
    // does for real, and the bottom hand drifts up to 3 cm between keyframes.)
    grounded: ['kneeL'],
    planted: ['kneeL', 'kneeR'],
    camera: { pitch: 35 },
    frames: [
      { pose: closed, hold: 400, move: 700, effort: 0.3 },
      { pose: halfway, hold: 0, move: 700, effort: 0.7 },
      { pose: opened, hold: 900, move: 650, effort: 1 },
      { pose: halfway, hold: 0, move: 650, effort: 0.7 },
    ],
  },

  // Step out to the side as both arms sweep overhead; step in; then the other foot.
  'step-jack': {
    frames: [
      { pose: stand, hold: 0, move: 380, effort: 0.6 },
      { pose: { ...stand, thighROut: 20, shinROut: 20, thighL: 19.5, shinL: -19.5, armLOut: 165, armROut: 165, forearmLOut: 168, forearmROut: 168 }, hold: 80, move: 380, effort: 1 },
      { pose: stand, hold: 0, move: 380, effort: 0.6 },
      { pose: { ...stand, thighLOut: 20, shinLOut: 20, thighR: 19.5, shinR: -19.5, armLOut: 165, armROut: 165, forearmLOut: 168, forearmROut: 168 }, hold: 80, move: 380, effort: 1 },
    ],
  },

  // High plank, hips low; drive one knee toward the chest, then the other.
  'mountain-climber': {
    anchor3: 'wristL',
    grounded: ['wristL', 'wristR'],
    planted: ['wristL', 'wristR'],
    camera: { pitch: 18 },
    frames: [
      { pose: { ...climb, ...kneeIn('R') }, hold: 0, move: 170, effort: 1 },
      { pose: { ...climb, ...switching('R'), torso: 92 }, hold: 0, move: 170, effort: 1 },
      { pose: { ...climb, ...kneeIn('L') }, hold: 0, move: 170, effort: 1 },
      { pose: { ...climb, ...switching('L'), torso: 92 }, hold: 0, move: 170, effort: 1 },
    ],
  },
}
