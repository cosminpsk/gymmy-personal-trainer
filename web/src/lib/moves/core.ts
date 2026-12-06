// Core family: dead bug with a bell, planks, plank pull-through, side plank.
// Angles: rig.ts (0 down, 90 forward, 180 up); <seg>Out swings a limb toward its
// own side; torsoRoll turns the whole body about the spine (negative: left side
// down). Plank poses were solved so elbows or hands and toes rest on the floor.
import type { Move, Pose } from '../rig'
import { lying, plank } from './base'

// Lying, bell held by the horns straight above the chest, knees over the hips.
const bugArms = { armL: 180, armR: 180, armLOut: -8, armROut: -8, forearmL: 180, forearmR: 180, forearmLOut: -8, forearmROut: -8 }
const bugLegs = { thighL: 180, shinL: 90, thighR: 180, shinR: 90, footL: 180, footR: 180 }

// Forearm plank: elbows under the shoulders, forearms flat and pointing forward.
const forearmPlank: Pose = { ...plank(97.6, 0, 0, 90, -6) }

// High plank with feet wide, and the left hand's reach under the body (to the
// bell under the right shoulder) and drag (under the chest, to under the left shoulder).
const widePlank: Pose = { ...plank(108.8, 4.8, 5.4, 3.3, 7), thighLOut: 8, thighROut: 8, shinLOut: 8, shinROut: 8 }
const reachUnder: Pose = { ...widePlank, armL: -54.3, armLOut: -29.1, forearmL: -5.2, forearmLOut: -54.1 }
const dragMid: Pose = { ...widePlank, armL: -74, armLOut: -8.5, forearmL: 13.8, forearmLOut: -30.5 }
const dragAcross: Pose = { ...widePlank, armL: -81.4, armLOut: 0, forearmL: 14.3, forearmLOut: 0 }

// On the left forearm, body rolled onto its side and straight; top hand on the hip.
const sidePlank: Pose = {
  torso: 104.9, torsoRoll: -90,
  thighL: -75.1, shinL: -75.1, footL: 14.9, thighR: -75.1, shinR: -75.1, footR: 14.9,
  armL: 0, armLOut: 90, forearmL: 0, forearmLOut: 0,
  armR: -75, armROut: 8, forearmR: -75, forearmROut: 8,
}

// A hold: the position, with a small nod of the head as the breath goes in and out.
const hold = (pose: Pose): Move['frames'] => [
  { pose, hold: 2500, move: 900, effort: 1 },
  { pose: { ...pose, head: 4 }, hold: 600, move: 900, effort: 1 },
]

export const CORE: Record<string, Move> = {
  // Bell still above the chest; slowly extend one leg long and bring it back.
  'kb-dead-bug': {
    perSide: true,
    grounded: ['pelvis', 'head'],
    bell: { hand: 'both', style: 'horns' },
    camera: { pitch: 30 },
    frames: [
      { pose: { ...lying, ...bugArms, ...bugLegs }, hold: 400, move: 1500, effort: 0.5 },
      { pose: { ...lying, ...bugArms, ...bugLegs, thighR: 96, shinR: 96, footR: 186 }, hold: 600, move: 1300, effort: 1 },
    ],
  },

  // One straight line from head to heels on the forearms; hold and breathe.
  plank: {
    anchor3: 'toeL',
    grounded: ['toeL', 'toeR', 'elbowL', 'elbowR'],
    planted: ['toeL', 'toeR', 'elbowL', 'elbowR', 'wristL', 'wristR'],
    camera: { pitch: 18 },
    frames: hold(forearmPlank),
  },

  // Reach under with the left hand, drag the bell across, plant the hand; the other side drags it back.
  'plank-pull-through': {
    anchor3: 'toeL',
    perSide: true,
    grounded: ['toeL', 'toeR', 'wristR'],
    planted: ['toeL', 'toeR', 'wristR'],
    bell: { hand: 'L', style: 'hang' },
    camera: { pitch: 22 },
    frames: [
      { pose: widePlank, hold: 300, move: 700, effort: 0.5, bellStyle: 'floor' },
      { pose: reachUnder, hold: 200, move: 450, effort: 0.9, bellStyle: 'hang' },
      { pose: dragMid, hold: 0, move: 450, effort: 1, bellStyle: 'hang' },
      { pose: dragAcross, hold: 200, move: 700, effort: 1, bellStyle: 'hang' },
    ],
  },

  // On one forearm, hips up in a straight line, top hip forward; hold, then the other side.
  'side-plank': {
    anchor3: 'ankleL',
    perSide: true,
    grounded: ['elbowL', 'wristL', 'ankleL', 'heelL'],
    planted: ['elbowL', 'wristL', 'ankleL', 'heelL'],
    camera: { pitch: 15 },
    frames: hold(sidePlank),
  },
}
