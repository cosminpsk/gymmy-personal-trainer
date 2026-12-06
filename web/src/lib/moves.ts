// Exercise animations (see rig.ts for the angle convention: 0 = straight down,
// 90 = forward, 180 = up; pose3d.ts for the sideways, twist and roll angles).
// moves.test.ts checks every frame: nothing below the floor, grounded joints on
// it, planted joints not sliding and the bell in hand.
import type { Move } from './rig'

import { FEET, lying, stand } from './moves/base'
import { HINGE } from './moves/hinge'
import { SQUAT } from './moves/squat'
import { PUSH } from './moves/push'
import { PULL } from './moves/pull'
import { CORE } from './moves/core'
import { GETUP } from './moves/getup'

export { FEET, lying, stand }

export const MOVES: Record<string, Move> = {
  ...HINGE,
  ...SQUAT,
  ...PUSH,
  ...PULL,
  ...CORE,
  ...GETUP,
  // Hips back with a flat back until the bell nearly touches the floor, then
  // drive the floor away and stand tall.
  'kb-deadlift': {
    anchor3: 'ankleL',
    grounded: [...FEET],
    planted: [...FEET],
    bell: { hand: 'both', style: 'hang' },
    frames: [
      { pose: { ...stand, armLOut: -6, armROut: -6 }, hold: 500, move: 1300, effort: 0.5 },
      { pose: { ...stand, torso: 118, thighL: 64, thighR: 64, shinL: -10, shinR: -10, armLOut: -6, armROut: -6 }, hold: 250, move: 1000, effort: 1 },
    ],
  },

  // Bell held at the chest; sit back until you touch the box, stand up.
  'box-goblet-squat': {
    anchor3: 'ankleL',
    grounded: [...FEET],
    planted: [...FEET],
    bell: { hand: 'both', style: 'goblet' },
    box: { x: -0.22, h: 0.45 },
    frames: [
      { pose: { ...stand, thighLOut: 12, thighROut: 12, armL: 10, armR: 10, armLOut: 12, armROut: 12, forearmL: 165, forearmR: 165, forearmLOut: -30, forearmROut: -30 }, hold: 500, move: 1400, effort: 0.4 },
      {
        pose: { ...stand, torso: 155, thighL: 78, thighR: 78, shinL: -22, shinR: -22, thighLOut: 12, thighROut: 12, armL: 30, armR: 30, armLOut: 12, armROut: 12, forearmL: 170, forearmR: 170, forearmLOut: -30, forearmROut: -30 },
        hold: 400,
        move: 1000,
        effort: 1,
      },
    ],
  },

  // Lying down, upper arm on the floor at 45°; press the bell straight up over the shoulder.
  'kb-floor-press': {
    perSide: true,
    grounded: ['pelvis', 'head', 'heelL', 'heelR'],
    bell: { hand: 'L', style: 'stack' },
    camera: { pitch: 35 },
    frames: [
      { pose: { ...lying, forearmL: 180, forearmLOut: 0 }, hold: 300, move: 900, effort: 0.6 },
      { pose: { ...lying, armL: 180, armLOut: 0, forearmL: 180, forearmLOut: 0 }, hold: 500, move: 1400, effort: 1 },
    ],
  },

  // Arms up, knees over hips; reach one arm overhead and the opposite leg long,
  // hovering just above the floor, then back.
  'dead-bug': {
    perSide: true,
    grounded: ['pelvis', 'head'],
    camera: { pitch: 30 },
    frames: [
      {
        pose: { ...lying, armL: 180, armLOut: 0, forearmL: 180, forearmLOut: 0, armR: 180, armROut: 0, forearmR: 180, forearmROut: 0, thighL: 180, shinL: 90, thighR: 180, shinR: 90, footL: 180, footR: 180 },
        hold: 400,
        move: 1400,
        effort: 0.5,
      },
      {
        pose: { ...lying, armL: 266, armLOut: 0, forearmL: 266, forearmLOut: 0, armR: 180, armROut: 0, forearmR: 180, forearmROut: 0, thighL: 180, shinL: 90, thighR: 96, shinR: 96, footL: 180, footR: 186 },
        hold: 600,
        move: 1200,
        effort: 1,
      },
    ],
  },

  // Walk tall with the bell in one hand; don't lean toward it.
  'suitcase-carry': {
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
    anchor3: 'ankleL',
    perSide: true,
    grounded: ['heelL', 'kneeR'],
    planted: ['heelL', 'kneeR'],
    frames: [
      {
        pose: { ...stand, thighL: 95, shinL: 0, footL: 90, thighR: -2, shinR: -90, footR: -30, armL: 25, forearmL: 70, armR: 15, forearmR: 60 },
        hold: 600,
        move: 1500,
        effort: 0,
      },
      {
        pose: { ...stand, thighL: 97, shinL: -8, footL: 90, thighR: -10, shinR: -90, footR: -30, armL: 25, forearmL: 70, armR: 15, forearmR: 60 },
        hold: 2500,
        move: 1200,
        effort: 1,
      },
    ],
  },
}

/** A variation that reuses another move: slower overall (speed < 1), held still at one frame, or retimed frame by frame. */
export interface MoveAlias {
  base: string
  speed?: number
  holdAt?: number
  timing?: Record<number, { move?: number; hold?: number }>
}

export const MOVE_ALIASES: Record<string, MoveAlias> = {
  'kb-deadlift-tempo': { base: 'kb-deadlift', speed: 0.45 },
  'goblet-squat-tempo': { base: 'goblet-squat', timing: { 0: { move: 3000 } } }, // three seconds down
  'goblet-squat-pause': { base: 'goblet-squat', timing: { 1: { hold: 2000 } } }, // two seconds at the bottom
  'goblet-squat-hold': { base: 'goblet-squat', holdAt: 1 },
}

/** The move for an exercise id, resolving aliases. */
export function moveFor(id: string): Move | undefined {
  if (MOVES[id]) return MOVES[id]
  const a = MOVE_ALIASES[id]
  const base = a && MOVES[a.base]
  if (!base) return undefined
  if (a.holdAt !== undefined) return { ...base, frames: [{ ...base.frames[a.holdAt], hold: 4000, move: 0 }] }
  const speed = a.speed ?? 1
  return {
    ...base,
    frames: base.frames.map((f, i) => ({
      ...f,
      move: a.timing?.[i]?.move ?? f.move / speed,
      hold: a.timing?.[i]?.hold ?? f.hold,
    })),
  }
}
