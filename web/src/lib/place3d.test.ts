import { describe, expect, it } from 'vitest'
import { BELL3, place3 } from './place3d'
import { RADIUS3, J3S } from './pose3d'
import type { Move, Pose } from './rig'

const stand: Pose = {
  torso: 180,
  thighL: 0, shinL: 0, footL: 90,
  thighR: 0, shinR: 0, footR: 90,
  armL: 0, forearmL: 0, armR: 0, forearmR: 0,
}
const bottom: Pose = { ...stand, torso: 118, thighL: 64, thighR: 64, shinL: -10, shinR: -10 }

const hinge: Move = {
  anchor3: 'ankleL',
  frames: [
    { pose: stand, hold: 500, move: 1000, effort: 0.5 },
    { pose: bottom, hold: 200, move: 1000, effort: 1 },
  ],
  bell: { hand: 'both', style: 'hang' },
}
const lowest = (j: ReturnType<typeof place3>['joints']) => Math.min(...J3S.map((k) => j[k][1] - RADIUS3[k]))

describe('place3', () => {
  it('rests the lowest point on the floor', () => {
    expect(lowest(place3(hinge, 0).joints)).toBeCloseTo(0, 6)
    expect(lowest(place3(hinge, 1600).joints)).toBeCloseTo(0, 6)
  })
  it('keeps the anchor joint where it started, horizontally', () => {
    const a = place3(hinge, 0).joints.ankleL
    const b = place3(hinge, 1600).joints.ankleL
    expect(b[0]).toBeCloseTo(a[0], 6)
    expect(b[2]).toBeCloseTo(a[2], 6)
  })
  it('hangs a two-hand bell below the middle of the wrists', () => {
    const p = place3(hinge, 1600)
    const mid = (p.joints.wristL[1] + p.joints.wristR[1]) / 2
    expect(p.bell![1]).toBeLessThan(mid - BELL3.r)
    expect(p.bellHand).toBe('both')
  })
  it('racks a bell against the chest', () => {
    const rack: Move = { frames: [{ pose: { ...stand, armL: -10, forearmL: 160 }, hold: 1, move: 1, effort: 1 }], bell: { hand: 'L', style: 'rack' } }
    const p = place3(rack, 0)
    const d = Math.hypot(...([0, 1, 2] as const).map((i) => p.bell![i] - p.joints.chest[i]))
    expect(d).toBeLessThan(0.33)
  })
  it('moves a one-hand bell to the other hand on the mirrored side', () => {
    const m: Move = { ...hinge, perSide: true, bell: { hand: 'L', style: 'hang' } }
    const first = place3(m, 100)
    const second = place3(m, 2700 + 100)
    expect(first.side).toBe(0)
    expect(second.side).toBe(1)
    expect(second.bellHand).toBe('R')
    expect(Math.abs(second.bell![2] - second.joints.wristR[2])).toBeLessThan(0.05)
  })
  it('holds a bottoms-up bell above the hands', () => {
    const m: Move = { frames: [{ pose: { ...stand, armL: 20, forearmL: 150, armR: 20, forearmR: 150 }, hold: 1, move: 1, effort: 1 }], bell: { hand: 'both', style: 'bottomUp' } }
    const p = place3(m, 0)
    const mid = (p.joints.wristL[1] + p.joints.wristR[1]) / 2
    expect(p.bell![1]).toBeGreaterThan(mid + 0.05)
  })
  it('lets a frame hand the bell to the other hand', () => {
    const m: Move = {
      frames: [
        { pose: stand, hold: 100, move: 100, effort: 1, bellHand: 'L' },
        { pose: stand, hold: 100, move: 100, effort: 1, bellHand: 'R' },
      ],
      bell: { hand: 'L', style: 'hang' },
    }
    expect(place3(m, 50).bellHand).toBe('L')
    expect(place3(m, 250).bellHand).toBe('R')
  })
})

describe('bell styles over a move', () => {
  const swingMove: Move = {
    frames: [
      { pose: { ...stand, armL: 90, forearmL: 90, armR: 90, forearmR: 90 }, hold: 100, move: 1000, effort: 1, bellStyle: 'swing', bellHand: 'both' },
      { pose: { ...stand, armL: -10, forearmL: 160 }, hold: 100, move: 1000, effort: 1, bellStyle: 'rack', bellHand: 'L' },
    ],
    bell: { hand: 'both', style: 'swing' },
  }
  it('swings the bell out along the forearms', () => {
    const p = place3(swingMove, 50)
    const mid = (p.joints.wristL[0] + p.joints.wristR[0]) / 2
    expect(p.bell![0]).toBeGreaterThan(mid + 0.1) // arms forward: the bell is further forward
    expect(Math.abs(p.bell![1] - p.joints.wristL[1])).toBeLessThan(0.02)
  })
  it('blends smoothly from one style to the next during a move', () => {
    const at = (t: number) => place3(swingMove, t).bell!
    const steps = Array.from({ length: 50 }, (_, i) => at(100 + i * 20))
    for (let i = 1; i < steps.length; i++) {
      const d = Math.hypot(steps[i][0] - steps[i - 1][0], steps[i][1] - steps[i - 1][1], steps[i][2] - steps[i - 1][2])
      expect(d, `step ${i}`).toBeLessThan(0.06)
    }
  })
})

describe('a bell left on the floor', () => {
  const reach: Pose = { ...stand, torso: 100, armL: 10, forearmL: 10 }
  const m: Move = {
    frames: [
      { pose: reach, hold: 100, move: 100, effort: 1, bellStyle: 'hang' },
      { pose: stand, hold: 100, move: 100, effort: 0, bellStyle: 'floor' },
    ],
    bell: { hand: 'L', style: 'hang' },
  }
  it('stays where the hand let go while the hand moves away', () => {
    const held = place3(m, 50).bell!
    for (const t of [120, 150, 199, 250]) {
      const p = place3(m, t)
      for (let i = 0; i < 3; i++) expect(p.bell![i], `t ${t}`).toBeCloseTo(held[i], 6)
    }
    expect(place3(m, 250).bellHand).toBeNull()
    expect(place3(m, 50).bellHand).toBe('L')
  })
  it('is picked up on one side where the other side left it', () => {
    const ps: Move = {
      perSide: true,
      frames: [
        { pose: stand, hold: 100, move: 100, effort: 0, bellStyle: 'floor' },
        { pose: { ...reach, armLOut: 30, forearmLOut: 30 }, hold: 100, move: 100, effort: 1, bellStyle: 'hang' },
      ],
      bell: { hand: 'L', style: 'hang' },
    }
    const leftAt = place3(ps, 250).bell! // side 0 holding frame 1
    const startOfSide1 = place3(ps, 400 + 50).bell! // side 1, frame 0: on the floor
    expect(startOfSide1[2]).toBeCloseTo(leftAt[2], 6)
    const startOfSide0 = place3(ps, 50).bell! // wraps back to side 1's last hold
    expect(startOfSide0[2]).toBeCloseTo(-leftAt[2], 6)
  })
})
