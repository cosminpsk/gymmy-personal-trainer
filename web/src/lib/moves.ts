// Exercise animations for the jointed figure (see rig.ts for the angle convention:
// 0 = straight down, 90 = forward, 180 = up; the figure faces right).
// Each pose was worked out so feet, knees and backs stay on the floor where they
// should; moves.test.ts checks that for every frame.
import type { Move, Pose } from './rig'

const stand: Pose = {
  torso: 180,
  thighL: 0, shinL: 0, footL: 90,
  thighR: 0, shinR: 0, footR: 90,
  armL: 0, forearmL: 0, armR: 0, forearmR: 0,
}

// Lying on the back, head to the left, knees bent and feet flat.
const lying: Pose = {
  torso: -90,
  thighL: 145, shinL: 12.5, footL: 90,
  thighR: 145, shinR: 12.5, footR: 90,
  armL: 60, forearmL: 90, armR: 60, forearmR: 90, armLs: 0.3, armRs: 0.3,
}

export const MOVES: Record<string, Move> = {
  // Hips back with a flat back until the bell nearly touches the floor, then
  // drive the floor away and stand tall.
  'kb-deadlift': {
    anchor: 'ankleL',
    anchorX: 112,
    grounded: ['ankleL', 'ankleR', 'toeL', 'toeR'],
    bell: { hand: 'both', style: 'hang' },
    frames: [
      { pose: stand, hold: 500, move: 1300, effort: 0.5 },
      { pose: { ...stand, torso: 118, thighL: 64, thighR: 64, shinL: -10, shinR: -10 }, hold: 250, move: 1000, effort: 1 },
    ],
  },

  // Bell held at the chest; sit back until you touch the box, stand up.
  'box-goblet-squat': {
    anchor: 'ankleL',
    anchorX: 135,
    grounded: ['ankleL', 'ankleR', 'toeL', 'toeR'],
    bell: { hand: 'both', style: 'goblet' },
    box: { x: 92, w: 26, h: 43 },
    frames: [
      { pose: { ...stand, armL: -5, armR: -5, forearmL: 140, forearmR: 140 }, hold: 500, move: 1400, effort: 0.4 },
      {
        pose: { ...stand, torso: 155, thighL: 78, thighR: 78, shinL: -22, shinR: -22, armL: -5, armR: -5, forearmL: 140, forearmR: 140 },
        hold: 400,
        move: 1000,
        effort: 1,
      },
    ],
  },

  // Lying down, elbow on the floor; press the bell straight up over the shoulder.
  'kb-floor-press': {
    anchor: 'hip',
    anchorX: 150,
    perSide: true,
    grounded: ['hip', 'head', 'ankleL', 'ankleR'],
    bell: { hand: 'L', style: 'stack' },
    frames: [
      { pose: { ...lying, forearmL: 180 }, hold: 300, move: 900, effort: 0.6 },
      { pose: { ...lying, armL: 180, forearmL: 180, armLs: 1 }, hold: 500, move: 1400, effort: 1 },
    ],
  },

  // Arms up, knees over hips; reach one arm overhead and the opposite leg long,
  // hovering just above the floor, then back.
  'dead-bug': {
    anchor: 'hip',
    anchorX: 140,
    perSide: true,
    grounded: ['hip', 'head', 'shoulder'],
    frames: [
      {
        pose: { ...lying, armL: 180, forearmL: 180, armR: 180, forearmR: 180, armLs: 1, armRs: 1, thighL: 180, shinL: 90, thighR: 180, shinR: 90, footL: 180, footR: 180 },
        hold: 400,
        move: 1400,
        effort: 0.5,
      },
      {
        pose: { ...lying, armL: 266, forearmL: 266, armR: 180, forearmR: 180, armLs: 1, armRs: 1, thighL: 180, shinL: 90, thighR: 96, shinR: 96, footL: 180, footR: 186 },
        hold: 600,
        move: 1200,
        effort: 1,
      },
    ],
  },

  // Walk tall with the bell in one hand; don't lean toward it.
  'suitcase-carry': {
    anchor: 'hip',
    floor: 'lowest',
    perSide: true,
    cyclesPerSide: 3,
    bell: { hand: 'L', style: 'hang' },
    frames: [
      { pose: { ...stand, thighL: 20, shinL: 20, footL: 105, thighR: -15, shinR: -30, footR: 75, armR: 18, forearmR: 30 }, hold: 0, move: 420, effort: 1 },
      { pose: { ...stand, thighR: 18, shinR: -30, footR: 70, forearmR: 8 }, hold: 0, move: 420, effort: 1 },
      { pose: { ...stand, thighR: 20, shinR: 20, footR: 105, thighL: -15, shinL: -30, footL: 75, armR: -15, forearmR: -8 }, hold: 0, move: 420, effort: 1 },
      { pose: { ...stand, thighL: 18, shinL: -30, footL: 70, forearmR: 8 }, hold: 0, move: 420, effort: 1 },
    ],
  },

  // Half-kneeling, back knee down; squeeze the back glute and shift forward
  // until the front of that hip stretches. Hold, then switch sides.
  'hip-flexor-stretch': {
    anchor: 'ankleL',
    anchorX: 150,
    perSide: true,
    grounded: ['ankleL', 'kneeR'],
    frames: [
      {
        pose: { ...stand, thighL: 90, shinL: 0, footL: 90, thighR: -23, shinR: -90, footR: -90, armL: 25, forearmL: 70, armR: 15, forearmR: 60 },
        hold: 600,
        move: 1500,
        effort: 0,
      },
      {
        pose: { ...stand, thighL: 95, shinL: -10.7, footL: 90, thighR: -35, shinR: -90, footR: -90, armL: 25, forearmL: 70, armR: 15, forearmR: 60 },
        hold: 2500,
        move: 1200,
        effort: 1,
      },
    ],
  },
}
