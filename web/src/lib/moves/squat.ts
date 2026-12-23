// Squat and lunge family: goblet and bodyweight squats, split squat, reverse
// lunges and Cossack squats. Angles: rig.ts (0 down, 90 forward, 180 up);
// <seg>Out swings a limb toward its own side. The split-stance and Cossack
// poses were solved so the planted feet stay put through every frame.
import type { Move, Pose } from '../rig'
import { FLAT_FEET, stand } from './base'

// Feet shoulder-width with the toes and knees turned a little out.
const squatStance = { thighLOut: 15, thighROut: 15, shinLOut: 5, shinROut: 5, footLOut: 12, footROut: 12 }
// Bell held by the horns at the chest, elbows down.
const goblet = (arm: number): Pose => ({
  ...stand,
  armL: arm, armR: arm, armLOut: 12, armROut: 12,
  forearmL: 165, forearmR: 165, forearmLOut: -30, forearmROut: -30,
})
// Hands on the hips, elbows out.
const handsOnHips = {
  armL: -15, armLOut: 40, forearmL: 16, forearmLOut: -41,
  armR: -15, armROut: 40, forearmR: 16, forearmROut: -41,
}
// Bell racked in the right hand; the left arm out a little for balance.
const rackR = { armR: 12, armROut: 10, forearmR: 165, forearmROut: -38, armL: 6, armLOut: 22, forearmL: 14, forearmLOut: 22 }

// Split stance, left foot forward, right heel up. top → halfway → bottom with the back knee just off the floor.
const splitTop = { thighL: 48.6, shinL: -4, thighR: -7.5, shinR: -55.5, footR: 50 }
const splitMid = { thighL: 69.4, shinL: -15.1, thighR: 4.2, shinR: -77.8, footR: 40 }
const splitBottom = { thighL: 89.4, shinL: -18.7, thighR: 8.1, shinR: -98, footR: 30 }
// Stepping back: the right foot off the floor on its way behind.
const stepBack = { thighL: 22, shinL: -6, thighR: -18, shinR: -62, footR: 40 }

// Squat from standing to the bottom and back; torso and arms per variation.
const squat = (top: Pose, bottom: Pose): Move['frames'] => [
  { pose: { ...top, ...squatStance }, hold: 500, move: 1400, effort: 0.4 },
  { pose: { ...bottom, ...squatStance, torso: bottom.torso, thighL: 100, thighR: 100, shinL: -32, shinR: -32 }, hold: 400, move: 1100, effort: 1 },
]

// Reverse lunge: step back, lower, drive back up. arms: what the upper body holds.
const lunge = (arms: Partial<Pose>, torso: number): Move['frames'] => [
  { pose: { ...stand, ...arms }, hold: 400, move: 600, effort: 0.3 },
  { pose: { ...stand, ...arms, ...stepBack, torso: 178 }, hold: 0, move: 600, effort: 0.6 },
  { pose: { ...stand, ...arms, ...splitBottom, torso }, hold: 300, move: 700, effort: 1 },
  { pose: { ...stand, ...arms, ...stepBack, torso: 178 }, hold: 0, move: 500, effort: 0.7 },
]

// Cossack: wide stance, toes out; sit over the left heel with the right leg straight, toes up.
const wideTop = { thighL: 0, shinL: 0, thighLOut: 23.6, shinLOut: 23.6, thighR: 0, shinR: 0, thighROut: 23.6, shinROut: 23.6, footLOut: 20, footROut: 20 }
const wideEarly = { ...wideTop, thighL: 19.6, shinL: -20.1, thighLOut: 18.9, shinLOut: 19.8, thighR: -1.7, shinR: -1.7, thighROut: 28, shinROut: 28, footR: 110 }
const wideMid = { ...wideTop, thighL: 30.5, shinL: -26.6, thighLOut: 24.7, shinLOut: 5.4, thighR: -3.1, shinR: -3.1, thighROut: 32.9, shinROut: 32.9, footR: 135 }
const wideBottom = { ...wideTop, thighL: 66.1, shinL: -33.1, thighLOut: 23.6, shinLOut: -21.8, thighR: 7, shinR: 7, thighROut: 51.5, shinROut: 51.5, footR: 180 }
const cossack = (arms: Partial<Pose>): Move['frames'] => [
  { pose: { ...stand, ...arms, ...wideTop }, hold: 400, move: 450, effort: 0.3 },
  { pose: { ...stand, ...arms, ...wideEarly, torso: 172 }, hold: 0, move: 500, effort: 0.5 },
  { pose: { ...stand, ...arms, ...wideMid, torso: 165 }, hold: 0, move: 650, effort: 0.7 },
  { pose: { ...stand, ...arms, ...wideBottom, torso: 150 }, hold: 400, move: 650, effort: 1 },
  { pose: { ...stand, ...arms, ...wideMid, torso: 165 }, hold: 0, move: 500, effort: 0.7 },
  { pose: { ...stand, ...arms, ...wideEarly, torso: 172 }, hold: 0, move: 450, effort: 0.5 },
]
const COSSACK_FEET: Pick<Move, 'grounded' | 'planted'> = { grounded: ['heelL', 'toeL', 'heelR'], planted: ['heelL', 'toeL', 'heelR'] }
const SPLIT_FEET: Pick<Move, 'grounded' | 'planted'> = { grounded: ['heelL', 'toeL', 'toeR'], planted: ['heelL', 'toeL', 'toeR'] }
const FRONT_FOOT: Pick<Move, 'grounded' | 'planted'> = { grounded: ['heelL', 'toeL'], planted: ['heelL', 'toeL'] }

export const SQUAT: Record<string, Move> = {
  // Sit down between the heels with a tall chest, elbows inside the knees, and stand.
  'goblet-squat': {
    anchor3: 'heelL',
    ...FLAT_FEET,
    bell: { hand: 'both', style: 'goblet' },
    frames: squat(goblet(10), { ...goblet(28), torso: 148 }),
  },

  // Arms out in front for balance.
  'bodyweight-squat': {
    anchor3: 'heelL',
    ...FLAT_FEET,
    frames: squat(
      { ...stand, armL: 85, armR: 85, forearmL: 88, forearmR: 88 },
      { ...stand, torso: 145, armL: 92, armR: 92, forearmL: 95, forearmR: 95 },
    ),
  },

  // Long stance, back heel up: straight down until the back knee nearly touches.
  'split-squat': {
    anchor3: 'heelL',
    perSide: true,
    ...SPLIT_FEET,
    frames: [
      { pose: { ...stand, ...handsOnHips, ...splitTop }, hold: 400, move: 650, effort: 0.3 },
      { pose: { ...stand, ...handsOnHips, ...splitMid, torso: 178 }, hold: 0, move: 650, effort: 0.7 },
      { pose: { ...stand, ...handsOnHips, ...splitBottom, torso: 176 }, hold: 300, move: 650, effort: 1 },
      { pose: { ...stand, ...handsOnHips, ...splitMid, torso: 178 }, hold: 0, move: 650, effort: 0.7 },
    ],
  },

  // Step back, kiss the knee down, drive through the front foot to come home.
  'goblet-reverse-lunge': {
    anchor3: 'heelL',
    perSide: true,
    ...FRONT_FOOT,
    bell: { hand: 'both', style: 'goblet' },
    frames: lunge(goblet(12), 172),
  },

  // Bell racked on the side of the stepping leg; stay tall, don't lean toward it.
  'rack-reverse-lunge': {
    anchor3: 'heelL',
    perSide: true,
    ...FRONT_FOOT,
    bell: { hand: 'R', style: 'rack' },
    frames: lunge(rackR, 176),
  },

  // Hands reach forward to a support; sit over one heel, the other leg straight.
  'assisted-cossack': {
    anchor3: 'heelL',
    perSide: true,
    ...COSSACK_FEET,
    frames: cossack({ armL: 70, armR: 70, forearmL: 80, forearmR: 80 }),
  },

  // The same with the bell close at the chest as a counterweight.
  'goblet-cossack': {
    anchor3: 'heelL',
    perSide: true,
    ...COSSACK_FEET,
    bell: { hand: 'both', style: 'goblet' },
    frames: cossack({ ...goblet(25) }),
  },
}
