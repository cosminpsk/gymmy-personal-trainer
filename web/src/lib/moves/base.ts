// Shared starting poses for the exercise animations (rig.ts angle convention).
import type { Move, Pose } from '../rig'

// Feet under the hips with daylight between them, never together.
export const stand: Pose = {
  torso: 180,
  thighL: 0, shinL: 0, footL: 90, thighLOut: 5, shinLOut: 5,
  thighR: 0, shinR: 0, footR: 90, thighROut: 5, shinROut: 5,
  armL: 0, forearmL: 0, armR: 0, forearmR: 0,
}

// Lying on the back, head behind (toward -x), knees bent and feet flat.
export const lying: Pose = {
  torso: -90,
  thighL: 145, shinL: 30, footL: 90,
  thighR: 145, shinR: 30, footR: 90,
  armL: 78, armLOut: 40, forearmL: 88, forearmLOut: 40,
  armR: 78, armROut: 40, forearmR: 88, forearmROut: 40,
}

export const FEET = ['heelL', 'heelR', 'toeL', 'toeR'] as const

/** Feet flat and still: grounded and planted for standing moves. */
export const FLAT_FEET: Pick<Move, 'grounded' | 'planted'> = { grounded: [...FEET], planted: [...FEET] }

/**
 * A straight body from heels to head at torso pitch t, on the toes, with both
 * arms set the same way (mirrored): the plank and push-up family.
 */
export const plank = (t: number, arm: number, armOut: number, fore: number, foreOut: number): Pose => ({
  torso: t,
  thighL: t - 180, shinL: t - 180, footL: t - 55,
  thighR: t - 180, shinR: t - 180, footR: t - 55,
  armL: arm, armLOut: armOut, forearmL: fore, forearmLOut: foreOut,
  armR: arm, armROut: armOut, forearmR: fore, forearmROut: foreOut,
})
