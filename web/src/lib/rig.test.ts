import { describe, expect, it } from 'vitest'
import { FLOOR, cycleMs, lerpPose, mirror, peakTime, place, sample, solve, type Move, type Pose } from './rig'

const stand: Pose = {
  torso: 180,
  thighL: 0, shinL: 0, footL: 90,
  thighR: 0, shinR: 0, footR: 90,
  armL: 0, forearmL: 0, armR: 0, forearmR: 0,
}

describe('solve', () => {
  it('stacks an upright figure: head over shoulders over hips over ankles', () => {
    const p = solve(stand)
    expect(p.hip).toEqual({ x: 0, y: 0 })
    expect(p.shoulder.x).toBeCloseTo(0)
    expect(p.shoulder.y).toBeLessThan(-40) // y grows downward
    expect(p.head.y).toBeLessThan(p.shoulder.y)
    expect(p.ankleL.x).toBeCloseTo(0)
    expect(p.ankleL.y).toBeGreaterThan(80)
    expect(p.toeL.x).toBeGreaterThan(p.ankleL.x) // facing right
    expect(p.wristL.y).toBeGreaterThan(p.hip.y) // arms hang past the hips
  })
  it('measures angles from straight down, 90 = forward', () => {
    const p = solve({ ...stand, armL: 90, forearmL: 90 })
    expect(p.wristL.y).toBeCloseTo(p.shoulder.y)
    expect(p.wristL.x).toBeGreaterThan(50)
  })
  it('foreshortens only the upper arm by its scale', () => {
    const full = solve({ ...stand, armL: 90, forearmL: 90 })
    const half = solve({ ...stand, armL: 90, forearmL: 90, armLs: 0.5 })
    expect(half.elbowL.x).toBeCloseTo(full.elbowL.x / 2)
    expect(half.wristL.x - half.elbowL.x).toBeCloseTo(full.wristL.x - full.elbowL.x)
  })
})

describe('lerpPose / mirror', () => {
  it('interpolates every angle', () => {
    const p = lerpPose(stand, { ...stand, torso: 120, thighL: 40 }, 0.5)
    expect(p.torso).toBe(150)
    expect(p.thighL).toBe(20)
    expect(p.shinL).toBe(0)
  })
  it('swaps near and far limbs', () => {
    const m = mirror({ ...stand, thighL: 90, armR: 180, armRs: 0.6 })
    expect(m.thighR).toBe(90)
    expect(m.thighL).toBe(0)
    expect(m.armL).toBe(180)
    expect(m.armLs).toBe(0.6)
  })
  it('swaps sideways angles and flips the signed whole-body angles', () => {
    const m = mirror({ ...stand, armLOut: 40, thighROut: 10, torsoRoll: 20, torsoSide: 5, twist: 30, yaw: 15 })
    expect(m.armROut).toBe(40)
    expect(m.armLOut).toBeUndefined()
    expect(m.thighLOut).toBe(10)
    expect(m.torsoRoll).toBe(-20)
    expect(m.torsoSide).toBe(-5)
    expect(m.twist).toBe(-30)
    expect(m.yaw).toBe(-15)
  })
  it('treats a missing sideways angle as 0', () => {
    expect(lerpPose(stand, { ...stand, thighLOut: 40 }, 0.5).thighLOut).toBe(20)
  })
})

const hinge: Move = {
  anchor: 'ankleL',
  frames: [
    { pose: stand, hold: 500, move: 1000, effort: 1 },
    { pose: { ...stand, torso: 130, thighL: 25, thighR: 25, shinL: -8, shinR: -8 }, hold: 200, move: 1000, effort: 0 },
  ],
}

describe('sample', () => {
  it('loops through holds and moves', () => {
    expect(cycleMs(hinge)).toBe(2700)
    expect(sample(hinge, 0).pose.torso).toBe(180)
    expect(sample(hinge, 400).pose.torso).toBe(180) // still holding
    const mid = sample(hinge, 1000).pose.torso // halfway through the move
    expect(mid).toBeLessThan(180)
    expect(mid).toBeGreaterThan(130)
    expect(sample(hinge, 1600).pose.torso).toBe(130)
    expect(sample(hinge, 2700).pose.torso).toBe(180) // wrapped
  })
  it('interpolates effort with the pose', () => {
    expect(sample(hinge, 0).effort).toBe(1)
    expect(sample(hinge, 1600).effort).toBe(0)
  })
  it('switches sides every cycle for one-sided moves', () => {
    const m = { ...hinge, perSide: true }
    expect(sample(m, 100).side).toBe(0)
    expect(sample(m, 2800).side).toBe(1)
    expect(sample(m, 5500).side).toBe(0)
    expect(sample(hinge, 2800).side).toBe(0)
  })
  it('can stay on one side for several cycles', () => {
    const m = { ...hinge, perSide: true, cyclesPerSide: 3 }
    expect(sample(m, 2800).side).toBe(0)
    expect(sample(m, 3 * 2700 + 10).side).toBe(1)
  })
})

describe('place', () => {
  it('keeps the anchor joint fixed on the floor through the move', () => {
    const a = place(hinge, sample(hinge, 0).pose)
    const b = place(hinge, sample(hinge, 1600).pose)
    expect(b.ankleL.x).toBeCloseTo(a.ankleL.x)
    expect(b.ankleL.y).toBeCloseTo(a.ankleL.y)
    expect(a.ankleL.y).toBeLessThan(FLOOR)
    expect(b.hip.x).toBeLessThan(a.hip.x) // hips go back in a hinge
  })
  it('can rest the lowest point on the floor instead (walking in place)', () => {
    const walk: Move = { anchor: 'hip', floor: 'lowest', frames: hinge.frames }
    const p = place(walk, { ...stand, thighL: 30 })
    expect(p.hip.x).toBeCloseTo(120)
    expect(p.ankleR.y + 5).toBeCloseTo(FLOOR) // the straight leg is the lowest
  })
})

describe('peakTime', () => {
  it('is the start of the hardest held pose (the still frame for reduced motion)', () => {
    expect(peakTime(hinge)).toBe(0) // the standing frame has effort 1
    const flipped: Move = { ...hinge, frames: [{ ...hinge.frames[0], effort: 0 }, { ...hinge.frames[1], effort: 1 }] }
    expect(peakTime(flipped)).toBe(500 + 1000)
    expect(sample(flipped, peakTime(flipped)).effort).toBe(1)
  })
})
