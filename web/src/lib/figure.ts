// Turns a move at a moment in time into flat shapes for the SVG figure.
// Body parts over the worked muscles tint toward effort red, more strongly
// during the hard part of the movement.
import { BELL_R, FLOOR, VIEW, bellAt, place, sample, sideJoint, type Move, type Pt } from './rig'

export type Shape =
  | { k: 'floor' }
  | { k: 'rect'; x: number; y: number; w: number; h: number }
  | { k: 'seg'; id: string; a: Pt; b: Pt; w: number; fill: string }
  | { k: 'dot'; id: string; c: Pt; r: number; fill: string }
  | { k: 'bell'; c: Pt; r: number }

const RED = '#e11d48'
const NEAR = '#5a6472'
const BODY = '#4b5461'
const FAR = '#363e48'

// Which muscles colour which part of the figure.
const PARTS: Record<string, string[]> = {
  torso: ['chest', 'abs', 'obliques', 'lower_back', 'lats_upper_back'],
  shoulder: ['front_delts', 'side_delts', 'rear_delts', 'traps'],
  hip: ['glutes', 'hip_flexors'],
  thigh: ['quads', 'hamstrings', 'adductors'],
  shin: ['calves'],
  upper: ['biceps', 'triceps'],
  fore: ['forearms'],
}

/** 0..1 tint strength: worked muscles glow faintly at rest and fully at peak effort. */
export function glow(intensity: number, effort: number): number {
  return Math.min(1, Math.max(0, intensity * (0.25 + 0.75 * effort)))
}

function tint(base: string, g: number): string {
  if (g <= 0.01) return base
  return `color-mix(in srgb, ${RED} ${Math.round(20 + 75 * g)}%, ${base})`
}

export function figure(move: Move, intensities: Record<string, number>, t: number): Shape[] {
  const { pose, effort, side } = sample(move, t)
  const p = place(move, pose, side)
  const level = (part: string) => glow(Math.max(0, ...PARTS[part].map((m) => intensities[m] ?? 0)), effort)
  const col = (part: string, base: string) => tint(base, level(part))

  const out: Shape[] = [{ k: 'floor' }]
  if (move.box) out.push({ k: 'rect', x: move.box.x, y: FLOOR - move.box.h, w: move.box.w, h: move.box.h })

  const bell = bellAt(move, p, side)
  const bellHand = move.bell && move.bell.hand !== 'both' ? sideJoint(`wrist${move.bell.hand}`, side) : null
  const bellShape: Shape | null = bell ? { k: 'bell', c: bell, r: BELL_R } : null
  if (bellShape && bellHand === 'wristR') out.push(bellShape) // far hand: behind the body

  const limbs = (s: 'L' | 'R', base: string) => {
    const arm: Shape[] = [
      { k: 'seg', id: `upper${s}`, a: p.shoulder, b: p[`elbow${s}`], w: 10, fill: col('upper', base) },
      { k: 'seg', id: `fore${s}`, a: p[`elbow${s}`], b: p[`wrist${s}`], w: 8.5, fill: col('fore', base) },
    ]
    const leg: Shape[] = [
      { k: 'seg', id: `thigh${s}`, a: p.hip, b: p[`knee${s}`], w: 15, fill: col('thigh', base) },
      { k: 'seg', id: `shin${s}`, a: p[`knee${s}`], b: p[`ankle${s}`], w: 11, fill: col('shin', base) },
      { k: 'seg', id: `foot${s}`, a: p[`ankle${s}`], b: p[`toe${s}`], w: 7, fill: base },
    ]
    return { arm, leg }
  }
  const far = limbs('R', FAR)
  const near = limbs('L', NEAR)

  out.push(...far.arm, ...far.leg)
  out.push({ k: 'seg', id: 'torso', a: p.hip, b: p.shoulder, w: 22, fill: col('torso', BODY) })
  out.push({ k: 'dot', id: 'hip', c: p.hip, r: 11, fill: col('hip', BODY) })
  out.push({ k: 'dot', id: 'shoulder', c: p.shoulder, r: 9, fill: col('shoulder', BODY) })
  out.push({ k: 'seg', id: 'neck', a: p.shoulder, b: p.head, w: 8, fill: BODY })
  out.push({ k: 'dot', id: 'head', c: p.head, r: 10, fill: BODY })
  out.push(...near.leg, ...near.arm)
  if (bellShape && bellHand !== 'wristR') out.push(bellShape)
  return out
}

export { VIEW, FLOOR }
