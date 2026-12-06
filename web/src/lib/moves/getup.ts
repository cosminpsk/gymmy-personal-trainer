// Get-up family: Turkish get-up and its partial versions. The body travels a
// long way while a hand and the feet stay planted, so each stage is written in
// world space (metres; x toward the feet when lying, y up, z the figure's
// right) and ik3.reach() turns it into rig angles. Between stages, frames are
// generated along an eased path so planted joints stay put all the way.
// Side 0: the bell is in the right hand, the right knee bends, and the body
// rolls onto the left elbow and hand. Anchored at the right ankle and ball, which
// the goals pin exactly; the stick heel swings a little as the body turns.
import { reach, type BodyGoal, type LimbGoal } from '../ik3'
import { skeleton, type V3 } from '../pose3d'
import type { Move } from '../rig'

type Goal = Omit<BodyGoal, 'wristR'>
interface Stage {
  goal: Goal
  hold: number // ms resting here
  move: number // ms on to the next stage
  effort: number
}

const unit = (v: V3): V3 => {
  const n = Math.hypot(...v) || 1
  return [v[0] / n, v[1] / n, v[2] / n]
}
const mixV = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
const mixL = (a: LimbGoal, b: LimbGoal, k: number): LimbGoal => ({ to: mixV(a.to, b.to, k), pole: mixV(a.pole, b.pole, k) })
const mixN = (a: number | undefined, b: number | undefined, k: number) => (a ?? 0) + ((b ?? 0) - (a ?? 0)) * k
function mix(a: Goal, b: Goal, k: number): Goal {
  return {
    pelvis: mixV(a.pelvis, b.pelvis, k),
    torso: mixN(a.torso, b.torso, k), roll: mixN(a.roll, b.roll, k), yaw: mixN(a.yaw, b.yaw, k), head: mixN(a.head, b.head, k),
    ankleL: mixL(a.ankleL, b.ankleL, k), ankleR: mixL(a.ankleR, b.ankleR, k), wristL: mixL(a.wristL, b.wristL, k),
    toeL: unit(mixV(a.toeL, b.toeL, k)), toeR: unit(mixV(a.toeR, b.toeR, k)),
  }
}

/** The bell arm punched straight up from its shoulder, wherever the body is. */
function bellUp(g: Goal): BodyGoal {
  const sh = skeleton(reach({ ...g, wristR: { to: [0, 0, 0], pole: [0, 0, 1] } })).shoulderR
  const top: V3 = [g.pelvis[0] + sh[0], g.pelvis[1] + sh[1] + 0.62, g.pelvis[2] + sh[2]]
  return { ...g, wristR: { to: top, pole: [0, 0, 1] } }
}

const ease = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2

/** Shift each angle by whole turns so it is within 180° of the previous frame's: blends take the short way. */
function unwrap(frames: Move['frames']) {
  for (let i = 1; i <= frames.length; i++) {
    const prev = frames[i - 1].pose as unknown as Record<string, number>
    const cur = frames[i % frames.length].pose as unknown as Record<string, number>
    for (const k of Object.keys(cur)) {
      if (i === frames.length) continue // the loop back to the start: check below
      while (cur[k] - (prev[k] ?? cur[k]) > 180) cur[k] -= 360
      while (cur[k] - (prev[k] ?? cur[k]) < -180) cur[k] += 360
    }
  }
  return frames
}

/** Frames through the stages and back to the first, `steps` generated frames per leg of the trip. */
function travel(stages: Stage[], steps = 12): Move['frames'] {
  const frames: Move['frames'] = []
  stages.forEach((st, i) => {
    const next = stages[(i + 1) % stages.length]
    for (let s = 0; s < steps; s++) {
      const k = ease(s / steps)
      frames.push({
        pose: reach(bellUp(mix(st.goal, next.goal, k))),
        hold: s === 0 ? st.hold : 0,
        move: st.move / steps,
        effort: st.effort + (next.effort - st.effort) * k,
        linear: true,
      })
    }
  })
  return unwrap(frames)
}

// Planted points shared by the stages.
const footR: LimbGoal = { to: [0.42, 0.115, 0.17], pole: [0.3, 1, 0.2] } // right foot flat, knee up
// Flat on the floor: tipped so the heel and the ball sit at the same height (pose3d's flat foot rests on its ball).
const toeR = unit([Math.cos((38 * Math.PI) / 180), -Math.sin((38 * Math.PI) / 180), 0])
const legOut: LimbGoal = { to: [0.745, 0.08, -0.53], pole: [0, 1, 0] } // left leg long at 30°, heel down
const toesUp = unit([0.3, 0.9, -0.2])
const handL: V3 = [-0.12, 0.045, -0.58] // left hand on the floor at 45°
const elbowL: V3 = [-0.31, 0.045, -0.39] // where the left elbow lands when rolling up
// Half-kneeling: left knee down, shin behind it, toes tucked; facing f.
const f = unit([0.72, 0, 0.7])
const kneeYaw = -44.4
const kneelAnkle: V3 = [-0.22, 0.15, -0.45]
const tucked = unit([-0.2, -1, -0.25])
const kneePole: V3 = [f[0], -0.2, f[2]] // the left knee comes forward and down
// The back foot's ball stays put as the heel rises to stand.
const ball: V3 = [kneelAnkle[0] + 0.14 * tucked[0], kneelAnkle[1] + 0.14 * tucked[1], kneelAnkle[2] + 0.14 * tucked[2]]
const standToe = unit([0.365, -0.863, 0.355])
const standAnkle: V3 = [ball[0] - 0.14 * standToe[0], ball[1] - 0.14 * standToe[1], ball[2] - 0.14 * standToe[2]]
const hangL = (pelvis: V3): LimbGoal => {
  // Left hand hanging by the hip, turned with the body.
  const r = (kneeYaw * Math.PI) / 180
  const local: V3 = [0.03, -0.05, -0.26]
  return { to: [pelvis[0] + local[0] * Math.cos(r) + local[2] * Math.sin(r), pelvis[1] + local[1], pelvis[2] - local[0] * Math.sin(r) + local[2] * Math.cos(r)], pole: [-1, 0, 0] }
}

// The left elbow bends toward where it lands when rolling up (worked out from the
// elbow stage's shoulder); every stage with the hand planted uses the same pole so
// the elbow never flips through the floor between stages.
const elbowGoal = { pelvis: [0, 0.12, 0] as V3, torso: -112.2, yaw: -30.1, roll: -12.3 }
const elbowPole: V3 = (() => {
  const sh = skeleton(reach({ ...elbowGoal, ankleL: legOut, ankleR: footR, wristL: { to: handL, pole: [0, 1, 0] }, wristR: { to: [0, 2, 0], pole: [0, 0, 1] }, toeL: toesUp, toeR })).shoulderL
  const shoulder: V3 = [sh[0] + elbowGoal.pelvis[0], sh[1] + elbowGoal.pelvis[1], sh[2] + elbowGoal.pelvis[2]]
  return [elbowL[0] - (shoulder[0] + handL[0]) / 2, elbowL[1] - (shoulder[1] + handL[1]) / 2, elbowL[2] - (shoulder[2] + handL[2]) / 2]
})()


// Lifted a little so, while the arm is still nearly straight, the elbow bends up and not into the floor.
const LIFT = 0.35
const planted: LimbGoal = { to: handL, pole: [elbowPole[0], elbowPole[1] + LIFT, elbowPole[2]] }

const S = {
  lying: { pelvis: [0, 0.12, 0], torso: -90, roll: 0, yaw: 0, ankleL: legOut, ankleR: footR, wristL: planted, toeL: toesUp, toeR } as Goal,
  elbow: { ...elbowGoal, ankleL: legOut, ankleR: footR, wristL: planted, toeL: toesUp, toeR } as Goal,
  hand: { pelvis: [0.02, 0.12, 0], torso: -139.3, yaw: -45.7, roll: -11.4, ankleL: legOut, ankleR: footR, wristL: planted, toeL: toesUp, toeR } as Goal,
  bridge: { pelvis: [0.06, 0.4, -0.05], torso: -113.5, yaw: -50.2, roll: 3.1, ankleL: legOut, ankleR: { ...footR, pole: [0.5, 1, 0.3] }, wristL: planted, toeL: toesUp, toeR } as Goal,
  sweep: { pelvis: [0.05, 0.5, -0.12], torso: -108.4, yaw: -49.5, roll: 4.1, ankleL: { to: kneelAnkle, pole: kneePole }, ankleR: { ...footR, pole: [0.5, 1, 0.3] }, wristL: planted, toeL: tucked, toeR } as Goal,
  kneel: { pelvis: [0.01, 0.5, -0.0885], torso: -180, yaw: kneeYaw, roll: 0, ankleL: { to: kneelAnkle, pole: kneePole }, ankleR: { ...footR, pole: [f[0], 0.3, f[2]] }, wristL: hangL([0.01, 0.5, -0.0885]), toeL: tucked, toeR } as Goal,
  stand: { pelvis: [0.03, 0.8, -0.1], torso: -180, yaw: kneeYaw, roll: 0, ankleL: { to: standAnkle, pole: [f[0], 0, f[2]] }, ankleR: { ...footR, pole: [f[0], 0.3, f[2]] }, wristL: hangL([0.03, 0.8, -0.1]), toeL: standToe, toeR } as Goal,
}

const st = (goal: Goal, hold: number, move: number, effort: number): Stage => ({ goal, hold, move, effort })
const GETUP_BELL = { hand: 'R', style: 'stack' } as const

export const GETUP: Record<string, Move> = {
  // Bell pressed up; roll onto the opposite elbow, eyes on the bell, and back down.
  'tgu-to-elbow': {
    anchor3: 'ankleR',
    perSide: true,
    grounded: ['toeR', 'wristL'],
    planted: ['ankleR', 'toeR', 'wristL'],
    bell: GETUP_BELL,
    camera: { pitch: 28 },
    frames: travel([st(S.lying, 500, 1300, 0.5), st(S.elbow, 500, 1300, 1)]),
  },

  // To the elbow, up to the hand, hips up into a high bridge; reverse each step.
  'half-get-up': {
    anchor3: 'ankleR',
    perSide: true,
    grounded: ['toeR', 'wristL'],
    planted: ['ankleR', 'toeR', 'wristL'],
    bell: GETUP_BELL,
    camera: { pitch: 24 },
    frames: travel([
      st(S.lying, 500, 1200, 0.5), st(S.elbow, 250, 1000, 0.8), st(S.hand, 250, 1000, 0.9), st(S.bridge, 600, 1000, 1),
      st(S.hand, 200, 1000, 0.9), st(S.elbow, 200, 1200, 0.8),
    ]),
  },

  // All the way to standing with the bell locked overhead, and all the way back down.
  'turkish-get-up': {
    anchor3: 'ankleR',
    perSide: true,
    grounded: ['toeR'],
    planted: ['ankleR', 'toeR'],
    bell: GETUP_BELL,
    camera: { pitch: 16 },
    frames: travel([
      st(S.lying, 500, 1100, 0.5), st(S.elbow, 200, 900, 0.8), st(S.hand, 200, 900, 0.9), st(S.bridge, 300, 1000, 1),
      st(S.sweep, 200, 1000, 0.9), st(S.kneel, 300, 1100, 0.9), st(S.stand, 800, 1100, 0.8),
      st(S.kneel, 300, 1000, 0.9), st(S.sweep, 200, 1000, 0.9), st(S.bridge, 200, 900, 1), st(S.hand, 200, 900, 0.9),
      st(S.elbow, 200, 1100, 0.8),
    ]),
  },
}
