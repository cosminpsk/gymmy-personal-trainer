import { describe, expect, it } from 'vitest'
import { bodyAxes, segmentDirs, skeleton, type V3 } from './pose3d'
import type { Pose } from './rig'

const stand: Pose = {
  torso: 180,
  thighL: 0, shinL: 0, footL: 90,
  thighR: 0, shinR: 0, footR: 90,
  armL: 0, forearmL: 0, armR: 0, forearmR: 0,
}

const close = (a: V3, b: V3) => {
  for (let i = 0; i < 3; i++) expect(a[i]).toBeCloseTo(b[i], 5)
}

describe('segmentDirs', () => {
  it('points legs straight down when standing (x forward, y up, z right)', () => {
    close(segmentDirs(stand).thighL, [0, -1, 0])
    close(segmentDirs(stand).torso, [0, 1, 0])
  })
  it('keeps the 2D pitch convention: 90 = forward', () => {
    close(segmentDirs({ ...stand, armL: 90 }).armL, [1, 0, 0])
  })
  it('swings a limb out toward its own side', () => {
    close(segmentDirs({ ...stand, armLOut: 90 }).armL, [0, 0, -1]) // left is -z
    close(segmentDirs({ ...stand, armROut: 90 }).armR, [0, 0, 1])
  })
  it('yaw turns the whole figure toward its left', () => {
    close(segmentDirs({ ...stand, yaw: 90, armL: 90 }).armL, [0, 0, -1])
  })
  it('twist turns the arms with the chest but leaves the legs alone', () => {
    const d = segmentDirs({ ...stand, twist: 90, armL: 90, armR: 90, thighL: 90 })
    close(d.armL, [0, 0, -1])
    close(d.thighL, [1, 0, 0])
  })
  it('leans the torso sideways toward the left', () => {
    const d = segmentDirs({ ...stand, torsoSide: 30 })
    expect(d.torso[2]).toBeLessThan(-0.4)
    expect(d.torso[1]).toBeGreaterThan(0.8)
  })
})

describe('skeleton', () => {
  it('stands with the head on top, hips apart and feet flat', () => {
    const s = skeleton(stand)
    expect(s.pelvis).toEqual([0, 0, 0])
    expect(s.head[1]).toBeGreaterThan(s.chest[1])
    expect(s.hipL[2]).toBeLessThan(0)
    expect(s.hipR[2]).toBeGreaterThan(0)
    expect(s.toeL[0]).toBeGreaterThan(s.ankleL[0]) // toes point forward
    expect(s.toeL[1]).toBeLessThan(s.ankleL[1]) // the ball of the foot sits below the ankle
  })
  it('rolls the body about its long axis: face down, roll 90 lifts the left shoulder', () => {
    const s = skeleton({ ...stand, torso: 90, torsoRoll: 90 })
    expect(s.shoulderL[1]).toBeGreaterThan(s.shoulderR[1] + 0.2)
  })
})

describe('bodyAxes', () => {
  it('gives the hip and shoulder lines pointing to the left', () => {
    close(bodyAxes(stand).hipLeft, [0, 0, -1])
    close(bodyAxes(stand).shoulderLeft, [0, 0, -1])
  })
  it('turns the shoulder line with the twist, but not the hips', () => {
    const a = bodyAxes({ ...stand, twist: 90 })
    close(a.shoulderLeft, [-1, 0, 0])
    close(a.hipLeft, [0, 0, -1])
  })
})
