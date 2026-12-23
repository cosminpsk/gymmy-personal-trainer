import { describe, expect, it } from 'vitest'
import { cycleMs, keyTimes, lerpPose, mirror, peakTime, sample, type Move, type Pose } from './rig'

const stand: Pose = {
  torso: 180,
  thighL: 0, shinL: 0, footL: 90,
  thighR: 0, shinR: 0, footR: 90,
  armL: 0, forearmL: 0, armR: 0, forearmR: 0,
}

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

describe('peakTime', () => {
  it('is the start of the hardest held pose (the still frame for reduced motion)', () => {
    expect(peakTime(hinge)).toBe(0) // the standing frame has effort 1
    const flipped: Move = { ...hinge, frames: [{ ...hinge.frames[0], effort: 0 }, { ...hinge.frames[1], effort: 1 }] }
    expect(peakTime(flipped)).toBe(500 + 1000)
    expect(sample(flipped, peakTime(flipped)).effort).toBe(1)
  })
  it('moves at an even pace through a linear frame', () => {
    const m: Move = {
      frames: [
        { pose: stand, hold: 0, move: 1000, effort: 0, linear: true },
        { pose: { ...stand, torso: 80 }, hold: 0, move: 1000, effort: 0 },
      ],
    }
    expect(sample(m, 250).pose.torso).toBeCloseTo(155, 6) // a quarter of the way, no easing
  })
})

describe('via and key poses', () => {
  const pose = (armL: number) => ({ ...stand, armL })
  const press: Move = {
    frames: [
      { pose: pose(0), hold: 100, move: 1000, effort: 0.4, via: pose(120) },
      { pose: pose(180), hold: 100, move: 1000, effort: 1 },
    ],
  }
  it('passes through the via pose halfway, without stopping there', () => {
    expect(sample(press, 600).pose.armL).toBeCloseTo(120)
    expect(sample(press, 100).pose.armL).toBeCloseTo(0)
    expect(sample(press, 1099.9).pose.armL).toBeCloseTo(180, 0)
    expect(sample(press, 650).pose.armL).toBeGreaterThan(125)
  })
  it('picks the start and the hardest pose', () => {
    expect(keyTimes(press).map((t) => sample(press, t).pose.armL)).toEqual([0, 180])
  })
  it('never picks more than four, and keeps the hardest', () => {
    const many: Move = { frames: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ pose: pose(i), hold: 10, move: 10, effort: i === 3 ? 1 : 0.5 })) }
    const got = keyTimes(many)
    expect(got).toHaveLength(4)
    expect(got.map((t) => sample(many, t).effort)).toContain(1)
  })
})
