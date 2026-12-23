// Hinge family: deadlift variations, swings, single-leg hinges, clean, high
// pull and glute bridges. Angles: rig.ts (0 down, 90 forward, 180 up);
// <seg>Out swings a limb toward its own side, negative across the body.
import { lerpPose, type Frame, type Move, type Pose } from '../rig'
import { FEET, FLAT_FEET, lying, stand } from './base'

// Feet wider than the hips for swings: the bell has to fit between the thighs.
const wide = { thighLOut: 13, thighROut: 13, shinLOut: 8, shinROut: 8, footLOut: 6, footROut: 6 }

// Bottom of the swing: hips back, bell high between the thighs.
const hike: Pose = {
  ...stand, ...wide,
  torso: 112, thighL: 62, thighR: 62, shinL: -12, shinR: -12,
  armL: -25, forearmL: -25, armR: -25, forearmR: -25,
  armLOut: -12, armROut: -12, forearmLOut: -12, forearmROut: -12,
}
// Top of the swing: standing tall, arms out level, the bell floating.
const float: Pose = {
  ...stand, ...wide,
  armL: 88, forearmL: 90, armR: 88, forearmR: 90,
  armLOut: -10, armROut: -10, forearmLOut: -6, forearmROut: -6,
}
// One hand on the bell (L); the other arm hangs by the side.
export const hikeL: Pose = { ...hike, armR: 0, forearmR: 0, armROut: 6, forearmROut: 6, armLOut: -16, forearmLOut: -14 }
const floatL: Pose = { ...float, armR: 0, forearmR: 0, armROut: 6, forearmROut: 6, armLOut: -14, forearmLOut: -8 }
const hikeR: Pose = { ...hike, armL: 0, forearmL: 0, armLOut: 6, forearmLOut: 6, armROut: -16, forearmROut: -14 }

// American swing: past the float the arms carry the bell on overhead, arms by
// the ears and the bell bottom to the ceiling. The hips finish their snap by
// the float, then only the arms move. The stroke is sampled into evenly paced
// frames, eased over the whole way up (or down), so the bell doesn't stall at
// the float as it would between two eased keyframes.
const overhead: Pose = {
  ...float,
  armL: 172, forearmL: 176, armR: 172, forearmR: 176,
  armLOut: -6, armROut: -6, forearmLOut: -6, forearmROut: -6,
}
const americanAt = (s: number): Pose => (s < 0.5 ? lerpPose(hike, float, 2 * s) : lerpPose(float, overhead, 2 * s - 1))
const easeInOut = (k: number) => 0.5 - Math.cos(Math.PI * k) / 2
const STROKE_STEPS = 8
function stroke(from: number, to: number, ms: number, effort: number): Frame[] {
  return Array.from({ length: STROKE_STEPS }, (_, k) => ({
    pose: americanAt(from + (to - from) * easeInOut(k / STROKE_STEPS)),
    hold: 0,
    move: ms / STROKE_STEPS,
    effort,
    linear: true,
  }))
}
const americanFrames: Frame[] = [...stroke(0, 1, 720, 1), ...stroke(1, 0, 720, 0.6)]
americanFrames[STROKE_STEPS] = { ...americanFrames[STROKE_STEPS], hold: 150 } // a beat overhead

// Standing on the left leg with the right hip and knee straight back.
const swingTiming = { hike: 480, float: 480 }

export const HINGE: Record<string, Move> = {
  // Back to a wall, heels a foot away: hips back until they touch it, shins vertical.
  'wall-hinge': {
    anchor3: 'heelL',
    ...FLAT_FEET,
    wall: { x: -0.36 },
    frames: [
      { pose: { ...stand, thighL: 4, thighR: 4, shinL: -4, shinR: -4 }, hold: 500, move: 1400, effort: 0.3 },
      { pose: { ...stand, torso: 128, thighL: 30, thighR: 30, shinL: -2, shinR: -2 }, hold: 400, move: 1200, effort: 1 },
    ],
  },

  // Hike the bell back high between the thighs, snap the hips so it floats to chest height.
  'two-hand-swing': {
    anchor3: 'heelL',
    ...FLAT_FEET,
    bell: { hand: 'both', style: 'swing' },
    frames: [
      { pose: hike, hold: 0, move: swingTiming.hike, effort: 0.6 },
      { pose: float, hold: 120, move: swingTiming.float, effort: 1 },
    ],
  },

  'one-arm-swing': {
    anchor3: 'heelL',
    ...FLAT_FEET,
    perSide: true,
    cyclesPerSide: 2,
    bell: { hand: 'L', style: 'swing' },
    frames: [
      { pose: hikeL, hold: 0, move: swingTiming.hike, effort: 0.6 },
      { pose: floatL, hold: 120, move: swingTiming.float, effort: 1 },
    ],
  },

  // Swing it on up to overhead with straight arms, ribs down.
  'american-swing': {
    anchor3: 'heelL',
    ...FLAT_FEET,
    bell: { hand: 'both', style: 'swing' },
    frames: americanFrames,
  },

  // Let go at the float and catch it with the other hand.
  'hand-to-hand-swing': {
    anchor3: 'heelL',
    ...FLAT_FEET,
    bell: { hand: 'L', style: 'swing' },
    frames: [
      { pose: hikeL, hold: 0, move: swingTiming.hike, effort: 0.6, bellHand: 'L' },
      { pose: float, hold: 0, move: 80, effort: 1, bellHand: 'L' },
      { pose: float, hold: 80, move: swingTiming.float, effort: 1, bellHand: 'R' },
      { pose: hikeR, hold: 0, move: swingTiming.hike, effort: 0.6, bellHand: 'R' },
      { pose: float, hold: 0, move: 80, effort: 1, bellHand: 'R' },
      { pose: float, hold: 80, move: swingTiming.float, effort: 1, bellHand: 'L' },
    ],
  },

  // Back foot on its toes like a kickstand; hinge over the front leg.
  'kickstand-rdl': {
    anchor3: 'heelL',
    perSide: true,
    grounded: ['heelL', 'toeL', 'toeR'],
    planted: ['heelL', 'toeL', 'toeR'],
    bell: { hand: 'both', style: 'hang' },
    frames: [
      { pose: { ...stand, thighR: -27, shinR: -14, footR: 35, armL: 14, armR: 14, forearmL: 14, forearmR: 14, armLOut: -8, armROut: -8, forearmLOut: -10, forearmROut: -10 }, hold: 500, move: 700, effort: 0.4 },
      // Halfway frames keep the back toes on the floor as the hips travel.
      { pose: { ...stand, torso: 146, thighL: 25, shinL: -5, thighR: 14, shinR: -37, footR: 35, armLOut: -6, armROut: -6 }, hold: 0, move: 700, effort: 0.7 },
      { pose: { ...stand, torso: 112, thighL: 50, shinL: -10, thighR: 40, shinR: -44, footR: 30, armLOut: -6, armROut: -6 }, hold: 300, move: 550, effort: 1 },
      { pose: { ...stand, torso: 146, thighL: 25, shinL: -5, thighR: 14, shinR: -37, footR: 35, armLOut: -6, armROut: -6 }, hold: 0, move: 550, effort: 0.7 },
    ],
  },

  // Stand on the left leg, bell in the right hand; the right leg reaches straight back.
  'single-leg-rdl': {
    anchor3: 'heelL',
    perSide: true,
    grounded: ['heelL', 'toeL'],
    planted: ['heelL', 'toeL'],
    bell: { hand: 'R', style: 'hang' },
    frames: [
      { pose: { ...stand, armL: 8, armLOut: 20, forearmL: 12, forearmLOut: 20 }, hold: 500, move: 1500, effort: 0.4 },
      {
        pose: { ...stand, torso: 102, thighL: 18, shinL: -10, thighR: -76, shinR: -78, footR: 10, armL: 10, armLOut: 35, forearmL: 20, forearmLOut: 35 },
        hold: 400,
        move: 1300,
        effort: 1,
      },
    ],
  },

  // Hike, then snap the hips with the elbow tucked so the bell lands softly in the rack.
  'one-arm-clean': {
    anchor3: 'heelL',
    ...FLAT_FEET,
    perSide: true,
    cyclesPerSide: 2,
    bell: { hand: 'L', style: 'rack' },
    frames: [
      { pose: { ...stand, ...wide, armL: 12, armLOut: 10, forearmL: 165, forearmLOut: -38 }, hold: 600, move: 550, effort: 0.4, bellStyle: 'rack' },
      { pose: hikeL, hold: 0, move: 550, effort: 0.7, bellStyle: 'swing' },
    ],
  },

  // Swing, then pull the elbow back and up so the bell finishes at chest height.
  'kb-high-pull': {
    anchor3: 'heelL',
    ...FLAT_FEET,
    perSide: true,
    cyclesPerSide: 2,
    bell: { hand: 'L', style: 'swing' },
    frames: [
      { pose: hikeL, hold: 0, move: 520, effort: 0.6 },
      { pose: { ...floatL, armL: -20, armLOut: 70, forearmL: 92, forearmLOut: -20 }, hold: 150, move: 520, effort: 1 },
    ],
  },

  // On the back, knees bent: drive through the heels to a straight line from knees to shoulders.
  'glute-bridge': {
    anchor3: 'heelL',
    grounded: [...FEET, 'head'],
    planted: ['heelL', 'heelR'],
    camera: { pitch: 25 },
    frames: [
      { pose: { ...lying, armL: 84, armLOut: 14, forearmL: 86, forearmLOut: 14, armR: 84, armROut: 14, forearmR: 86, forearmROut: 14 }, hold: 400, move: 1000, effort: 0.3 },
      { pose: { ...lying, torso: -68, thighL: 112, thighR: 112, shinL: 6, shinR: 6, armL: 70, armLOut: 14, forearmL: 82, forearmLOut: 14, armR: 70, armROut: 14, forearmR: 82, forearmROut: 14 }, hold: 900, move: 1000, effort: 1 },
    ],
  },

  // The same with the bell resting on the hips, held by the horns.
  'kb-glute-bridge': {
    anchor3: 'heelL',
    grounded: [...FEET, 'head'],
    planted: ['heelL', 'heelR'],
    bell: { hand: 'both', style: 'horns' },
    camera: { pitch: 25 },
    frames: [
      { pose: { ...lying, armL: 130, armLOut: 12, forearmL: 60, forearmLOut: -20, armR: 130, armROut: 12, forearmR: 60, forearmROut: -20 }, hold: 400, move: 1000, effort: 0.3 },
      { pose: { ...lying, torso: -68, thighL: 112, thighR: 112, shinL: 6, shinR: 6, armL: 150, armLOut: 12, forearmL: 85, forearmLOut: -20, armR: 150, armROut: 12, forearmR: 85, forearmROut: -20 }, hold: 900, move: 1000, effort: 1 },
    ],
  },
}
