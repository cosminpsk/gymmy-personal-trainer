import { describe, expect, it } from 'vitest'
import { armsReach, reach, type BodyGoal } from './ik3'
import { segmentDirs, skeleton, type V3 } from './pose3d'

const near = (a: V3, b: V3, tol = 1e-3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < tol
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const down45: V3 = [Math.SQRT1_2, -Math.SQRT1_2, 0]

describe('reach', () => {
  const goal: BodyGoal = {
    pelvis: [0.1, 0.5, -0.05],
    torso: 140, roll: 25, yaw: -30, twist: 10,
    ankleL: { to: [0.4, 0.09, -0.3], pole: [1, 0.5, 0] },
    ankleR: { to: [-0.3, 0.1, 0.25], pole: [1, 0, 0] },
    wristL: { to: [0.5, 0.6, -0.4], pole: [-1, 0, -1] },
    wristR: { to: [0.3, 1.2, 0.2], pole: [-1, 0, 1] },
    toeL: down45,
    toeR: [0, -1, 0],
  }
  it('puts hands and ankles on their targets, measured from the pelvis', () => {
    const s = skeleton(reach(goal))
    for (const [j, g] of [['ankleL', goal.ankleL], ['ankleR', goal.ankleR], ['wristL', goal.wristL], ['wristR', goal.wristR]] as const) {
      expect(near(s[j], sub(g.to, goal.pelvis)), j).toBe(true)
    }
  })
  it('bends the knee toward its pole', () => {
    const s = skeleton(reach(goal))
    const mid: V3 = [(s.hipL[0] + s.ankleL[0]) / 2, (s.hipL[1] + s.ankleL[1]) / 2, (s.hipL[2] + s.ankleL[2]) / 2]
    expect(s.kneeL[0] - mid[0]).toBeGreaterThan(0.05) // pole points +x
  })
  it('aims the toe line where asked', () => {
    const d = segmentDirs(reach(goal))
    expect(near(d.footL, down45)).toBe(true)
    expect(near(d.footR, [0, -1, 0])).toBe(true)
  })
  it('straightens a limb toward a target out of reach', () => {
    const s = skeleton(reach({ ...goal, wristR: { to: [0.2, 3, 0.3], pole: [0, 0, 1] } }))
    const up = sub(s.wristR, s.elbowR), upper = sub(s.elbowR, s.shoulderR)
    const cos = (up[0] * upper[0] + up[1] * upper[1] + up[2] * upper[2]) / (Math.hypot(...up) * Math.hypot(...upper))
    expect(cos).toBeGreaterThan(0.999)
  })
})

describe('armsReach', () => {
  it('moves only the hands, keeping the body as posed (twist and roll included)', () => {
    const body = { torso: 90, torsoRoll: -90, twist: -50, thighL: 0, shinL: -90, thighR: 0, shinR: -90, armL: 0, forearmL: 0, armR: 0, forearmR: 0 }
    const to: V3 = [0.5, 0.1, -0.35]
    const p = armsReach(body, { wristR: { to, pole: [0, 1, 0] } })
    const s = skeleton(p), s0 = skeleton(body)
    expect(near(s.wristR, to)).toBe(true)
    expect(near(s.wristL, s0.wristL)).toBe(true)
    expect(near(s.kneeL, s0.kneeL)).toBe(true)
  })
})
