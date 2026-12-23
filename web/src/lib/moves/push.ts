// Push family: overhead presses, push-ups and the overhead triceps extension.
// Angles: rig.ts (0 down, 90 forward, 180 up); <seg>Out swings a limb toward
// its own side, negative across the body. Push-up frames were solved so the
// hands and toes stay put while the body lowers in one straight line.
import type { Move, Pose } from '../rig'
import { FLAT_FEET, plank, stand } from './base'
import { hikeL } from './hinge'

// Bell racked in the left hand: elbow tucked, bell against the forearm and chest.
const rackL = { armL: 12, armLOut: 10, forearmL: 165, forearmLOut: -38 }
// Locked out overhead, biceps by the ear.
const overheadL = { armL: 172, armLOut: 10, forearmL: 176, forearmLOut: 6 }
const rackR = { armR: 12, armROut: 10, forearmR: 165, forearmROut: -38 }
const overheadR = { armR: 172, armROut: 10, forearmR: 176, forearmROut: 6 }
// The free arm hangs a little away from the side.
const freeR = { armR: 4, armROut: 14, forearmR: 8, forearmROut: 14 }
const freeL = { armL: 4, armLOut: 14, forearmL: 8, forearmLOut: 14 }
const wide = { thighLOut: 13, thighROut: 13, shinLOut: 8, shinROut: 8, footLOut: 6, footROut: 6 }

// Half-kneeling: left foot flat in front, right knee down (as the hip flexor stretch).
const halfKneel: Pose = { ...stand, thighL: 95, shinL: 0, footL: 90, thighR: -2, shinR: -90, footR: -30 }

// Halfway up the elbow points out to the front corner, the forearm straight up under the bell.
const midL = { armL: 78, armLOut: 42, forearmL: 176, forearmLOut: -4 }
const midR = { armR: 78, armROut: 42, forearmR: 176, forearmROut: -4 }

// Rack, press to lockout, lower to the rack. The bell sits on the back of the forearm overhead.
const press = (base: Pose, rack: Partial<Pose>, mid: Partial<Pose>, top: Partial<Pose>): Move['frames'] => [
  { pose: { ...base, ...rack }, hold: 600, move: 1000, effort: 0.4, bellStyle: 'rack', via: { ...base, ...mid } },
  { pose: { ...base, ...top }, hold: 500, move: 1300, effort: 1, bellStyle: 'stack', via: { ...base, ...mid } },
]

// Push-ups: hands and toes planted, the body lowers as one piece. The
// quarter frames (solved) keep the hands from drifting while the elbows bend.
const pushUp = (top: Pose, quarters: [Pose, Pose, Pose], bottom: Pose): Move['frames'] => {
  const [a, b, c] = quarters
  const down = (pose: Pose, effort: number) => ({ pose, hold: 0, move: 300, effort })
  const up = (pose: Pose, effort: number) => ({ pose, hold: 0, move: 225, effort })
  return [
    { pose: top, hold: 400, move: 300, effort: 0.5 },
    down(a, 0.6), down(b, 0.75), down(c, 0.9),
    { pose: bottom, hold: 250, move: 225, effort: 1 },
    up(c, 1), up(b, 0.9), up(a, 0.75),
  ]
}
const HANDS_AND_TOES: Pick<Move, 'grounded' | 'planted'> = {
  grounded: ['toeL', 'toeR', 'wristL', 'wristR'],
  planted: ['toeL', 'toeR', 'wristL', 'wristR'],
}

export const PUSH: Record<string, Move> = {
  // Kneeling on the right knee, bell racked on the same side; press straight up.
  'half-kneeling-press': {
    anchor3: 'ankleL',
    perSide: true,
    grounded: ['heelL', 'kneeR'],
    planted: ['heelL', 'kneeR'],
    bell: { hand: 'R', style: 'rack' },
    frames: press({ ...halfKneel, ...freeL }, rackR, midR, overheadR),
  },

  // Stand tall, glutes tight; forearm stays vertical as the bell goes up.
  'standing-press': {
    anchor3: 'heelL',
    ...FLAT_FEET,
    perSide: true,
    bell: { hand: 'L', style: 'rack' },
    frames: press({ ...stand, ...freeR }, rackL, midL, overheadL),
  },

  // Rack, press, back to the rack, drop into a hike and clean it up again.
  'clean-and-press': {
    anchor3: 'heelL',
    ...FLAT_FEET,
    perSide: true,
    bell: { hand: 'L', style: 'rack' },
    frames: [
      { pose: { ...stand, ...wide, ...freeR, ...rackL }, hold: 500, move: 1000, effort: 0.4, bellStyle: 'rack', via: { ...stand, ...wide, ...freeR, ...midL } },
      { pose: { ...stand, ...wide, ...freeR, ...overheadL }, hold: 400, move: 1000, effort: 1, bellStyle: 'stack', via: { ...stand, ...wide, ...freeR, ...midL } },
      { pose: { ...stand, ...wide, ...freeR, ...rackL }, hold: 200, move: 550, effort: 0.4, bellStyle: 'rack' },
      { pose: hikeL, hold: 0, move: 550, effort: 0.7, bellStyle: 'swing' },
    ],
  },

  // Hands on a table edge, body straight; lower the chest to the edge and push away.
  'incline-push-up': {
    anchor3: 'toeL',
    grounded: ['toeL', 'toeR'],
    planted: ['toeL', 'toeR', 'wristL', 'wristR'],
    box: { x: 0.97, h: 0.7, w: 0.5, across: 1, on: ['wristL', 'wristR'] },
    frames: pushUp(
      plank(148, 17.5, 8.8, 16, 7.6), [plank(142.43, 1.6, 40.7, 8.1, -23.8), plank(136.85, -27.3, 51.5, 2.9, -33), plank(131.28, -61.1, 54.9, -7.6, -35.6)],
      plank(125.7, -98.9, 44.1, -15.6, -26.8)),
  },

  // One solid plank; chest to a fist from the floor, elbows about 45°.
  'push-up': {
    anchor3: 'toeL',
    ...HANDS_AND_TOES,
    camera: { pitch: 18 },
    frames: pushUp(
      plank(108.8, 4.8, 5.4, 3.3, 7), [plank(104.58, -32.5, 14.8, 34.2, -3), plank(100.35, -44.2, 40.7, 30.9, -28.5), plank(96.13, -64.1, 52.1, 29.6, -38.7)],
      plank(91.9, -97.6, 45.2, 34.5, -32.7)),
  },

  // Hands under the shoulders, elbows brushing the ribs.
  'close-grip-push-up': {
    anchor3: 'toeL',
    ...HANDS_AND_TOES,
    camera: { pitch: 18 },
    frames: pushUp(
      plank(109, 4.8, 0, 3.3, 0), [plank(104.95, -31.6, 3.1, 34.8, -3.3), plank(100.9, -49.9, 6.2, 45.5, -6.6), plank(96.85, -66.7, 9.2, 51.7, -9.9)],
      plank(92.8, -85.6, 12.3, 53.1, -13.2)),
  },

  // Bell bottom-up overhead by the horns; elbows forward, bend only at the elbows.
  'overhead-triceps-extension': {
    anchor3: 'heelL',
    ...FLAT_FEET,
    bell: { hand: 'both', style: 'stack' },
    frames: [
      { pose: { ...stand, armL: 172, armR: 172, armLOut: -4, armROut: -4, forearmL: 180, forearmR: 180, forearmLOut: -12, forearmROut: -12 }, hold: 400, move: 1300, effort: 0.5 },
      { pose: { ...stand, armL: 155, armR: 155, armLOut: -4, armROut: -4, forearmL: 325, forearmR: 325, forearmLOut: -12, forearmROut: -12 }, hold: 300, move: 1000, effort: 1 },
    ],
  },
}
