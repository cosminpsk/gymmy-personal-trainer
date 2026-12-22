// Pull family: rows and curls. Angles: rig.ts (0 down, 90 forward, 180 up);
// <seg>Out swings a limb toward its own side, negative across the body.
import type { Move, Pose } from '../rig'
import { FLAT_FEET, lying, plank, stand } from './base'

// Hinged over with a flat back, knees soft.
const hinged: Pose = { ...stand, torso: 102, thighL: 24, thighR: 24, shinL: -8, shinR: -8 }
// Rowing arm (left): hanging long, then the elbow drives back past the ribs.
const hangL = { armL: 0, armLOut: 4, forearmL: 0, forearmLOut: 4 }
const rowL = { armL: -100, armLOut: 10, forearmL: 4, forearmLOut: 4 }
const hangR = { armR: 0, armROut: 4, forearmR: 0, forearmROut: 4 }
const rowR = { armR: -100, armROut: 10, forearmR: 4, forearmROut: 4 }

const row = (base: Pose, hang: Partial<Pose>, top: Partial<Pose>): Move['frames'] => [
  { pose: { ...base, ...hang }, hold: 400, move: 800, effort: 0.4 },
  { pose: { ...base, ...top }, hold: 400, move: 1200, effort: 1 },
]

// Staggered stance, left foot forward, left hand resting on the front thigh.
const staggered: Pose = {
  ...stand, torso: 125, thighL: 30, shinL: -10, thighR: -22.4, shinR: -22.4,
  armL: -44.8, armLOut: 2.7, forearmL: -11.7, forearmLOut: -20.3,
}

// Push-up position, feet wide, left hand on the bell's handle (solved: the
// body tips 6° and the bell arm bends so the right hand and both feet stay on the floor).
const renegade: Pose = {
  ...plank(109, 3.9, 9.9, 3.9, 9.9),
  thighLOut: 8, thighROut: 8, shinLOut: 8, shinROut: 8,
  torsoRoll: 6,
  torso: 113.6, thighL: -70.9, shinL: -70.9, footL: 54.1, thighR: -73.9, shinR: -73.9, footR: 51.1,
  armL: -40.3, armLOut: 0.6, forearmL: 60, forearmLOut: 0,
}

export const PULL: Record<string, Move> = {
  // Right hand on a bench, hinged over; row the bell in the left hand to the hip.
  'supported-row': {
    anchor3: 'heelL',
    perSide: true,
    grounded: ['heelL', 'heelR', 'toeL', 'toeR'],
    planted: ['heelL', 'heelR', 'toeL', 'toeR', 'wristR'],
    bell: { hand: 'L', style: 'hang' },
    box: { x: 0.62, h: 0.5, w: 0.45, across: 0.5, on: ['wristR'] },
    frames: row({ ...hinged, armR: 38, armROut: 0, forearmR: 38, forearmROut: 0 }, hangL, rowL),
  },

  // Free hand on the front thigh; row to the hip and lower to a full stretch.
  'bent-over-row': {
    anchor3: 'heelL',
    perSide: true,
    ...FLAT_FEET,
    bell: { hand: 'R', style: 'hang' },
    frames: row(staggered, hangR, rowR),
  },

  // From the push-up position, row the bell to the hip without twisting.
  'renegade-row': {
    anchor3: 'toeL',
    perSide: true,
    grounded: ['toeL', 'toeR', 'wristR'],
    planted: ['toeL', 'toeR', 'wristR'],
    bell: { hand: 'L', style: 'hang' },
    camera: { pitch: 20 },
    frames: [
      { pose: renegade, hold: 400, move: 800, effort: 0.6 },
      { pose: { ...renegade, armL: -95, armLOut: 6, forearmL: 2, forearmLOut: 0 }, hold: 400, move: 1100, effort: 1 },
    ],
  },

  // Both hands on the horns, elbows pinned; curl to the chest.
  'kb-curl': {
    anchor3: 'heelL',
    ...FLAT_FEET,
    bell: { hand: 'both', style: 'horns' },
    frames: [
      { pose: { ...stand, armL: 12, armR: 12, armLOut: -2, armROut: -2, forearmL: 25, forearmR: 25, forearmLOut: -18, forearmROut: -18 }, hold: 400, move: 900, effort: 0.4 },
      { pose: { ...stand, armL: 4, armR: 4, armLOut: -2, armROut: -2, forearmL: 150, forearmR: 150, forearmLOut: -18, forearmROut: -18 }, hold: 300, move: 1300, effort: 1 },
    ],
  },

  // On the back, knees bent, both hands on the horns: from over the chest, an
  // arc back behind the head with long arms, upper arms by the ears, then back.
  'kb-pullover': {
    grounded: ['pelvis', 'head', 'heelL', 'heelR'],
    bell: { hand: 'both', style: 'horns' },
    camera: { pitch: 30 },
    frames: [
      { pose: { ...lying, armL: 180, armR: 180, armLOut: -8, armROut: -8, forearmL: 186, forearmR: 186, forearmLOut: -16, forearmROut: -16 }, hold: 400, move: 1500, effort: 0.4 },
      { pose: { ...lying, armL: 252, armR: 252, armLOut: -8, armROut: -8, forearmL: 258, forearmR: 258, forearmLOut: -16, forearmROut: -16 }, hold: 300, move: 1200, effort: 1 },
    ],
  },

  // One hand on the handle, palm in, elbow pinned; curl toward the shoulder.
  'kb-hammer-curl': {
    anchor3: 'heelL',
    ...FLAT_FEET,
    perSide: true,
    bell: { hand: 'L', style: 'hang' },
    frames: [
      { pose: { ...stand, armL: 0, armLOut: 10, forearmL: 0, forearmLOut: 10 }, hold: 400, move: 900, effort: 0.4 },
      { pose: { ...stand, armL: 4, armLOut: 8, forearmL: 145, forearmLOut: 4 }, hold: 300, move: 1300, effort: 1 },
    ],
  },
}
