// A workout as a line of timed segments: get ready, warm-up moves, one slot
// per move per round with a breather between rounds, cool-down. The screen,
// the voice and the log all follow this one line.
import type { PlannedExercise, SessionPlan } from './types'

export type Segment =
  | { kind: 'ready'; secs: number }
  | { kind: 'warmup' | 'cooldown'; secs: number; exercise_id: string; per_side: boolean }
  | { kind: 'work'; secs: number; ex: number; round: number }
  | { kind: 'breather'; secs: number; round: number } // before this round
  | { kind: 'amrap'; secs: number }

export const READY_SECS = 10
/** In a timed hold: time to get into position, and to change sides. */
export const SETTLE_SECS = 5

export function buildFlow(plan: SessionPlan, perSide: (exerciseId: string) => boolean): Segment[] {
  const timed = (kind: 'warmup' | 'cooldown') =>
    (kind === 'warmup' ? plan.warmup : plan.cooldown).map((m): Segment => ({ kind, secs: m.secs, exercise_id: m.exercise_id, per_side: perSide(m.exercise_id) }))
  const work: Segment[] = []
  if (plan.amrap_mins) {
    work.push({ kind: 'amrap', secs: plan.amrap_mins * 60 })
  } else {
    for (let round = 0; round < plan.rounds; round++) {
      if (round && plan.round_rest_secs) work.push({ kind: 'breather', secs: plan.round_rest_secs, round })
      plan.exercises.forEach((e, ex) => work.push({ kind: 'work', secs: e.slot_secs, ex, round }))
    }
  }
  return [{ kind: 'ready', secs: READY_SECS }, ...timed('warmup'), ...work, ...timed('cooldown')]
}

/** The move a segment shows; a breather and "get ready" show the one after. */
export function segmentMove(segs: Segment[], at: number, plan: SessionPlan): string {
  const s = segs[at]
  if (!s) return ''
  if (s.kind === 'work') return plan.exercises[s.ex].exercise_id
  if (s.kind === 'warmup' || s.kind === 'cooldown') return s.exercise_id
  if (s.kind === 'amrap') return plan.exercises[0]?.exercise_id ?? ''
  return segmentMove(segs, at + 1, plan)
}

export interface Part { from: number; to: number; kind: 'settle' | 'hold' | 'switch' | 'rest'; side: 0 | 1 }

/** How a timed hold or carry fills its slot: settle, hold, change sides, hold, rest. */
export function holdParts(e: Pick<PlannedExercise, 'target' | 'per_side' | 'slot_secs'>): Part[] {
  const out: Part[] = []
  let t = 0
  const add = (kind: Part['kind'], secs: number, side: 0 | 1 = 0) => {
    if (secs > 0) out.push({ from: t, to: (t += secs), kind, side })
  }
  add('settle', SETTLE_SECS)
  add('hold', e.target)
  if (e.per_side) {
    add('switch', SETTLE_SECS)
    add('hold', e.target, 1)
  }
  add('rest', e.slot_secs - t)
  return out
}

export interface Cue { at: number; say?: string; beep?: 'tick' | 'go' | 'done' }

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** What the coach says and when (seconds into the segment). */
export function cuesFor(segs: Segment[], at: number, plan: SessionPlan, name: (id: string) => string, reps?: number): Cue[] {
  const s = segs[at]
  if (!s) return []
  const next = segs[at + 1]
  const nextName = next && next.kind !== 'breather' && next.kind !== 'amrap' ? name(segmentMove(segs, at + 1, plan)) : ''
  const count: Cue[] = s.secs > 8 ? [3, 2, 1].map((n) => ({ at: s.secs - n, beep: 'tick' })) : []
  const out: Cue[] = []
  switch (s.kind) {
    case 'ready':
      out.push({ at: 0, say: plan.amrap_mins && next?.kind === 'amrap' ? `${plan.name}. ${plan.amrap_mins} minutes. Get ready.` : `Let's go. First up: ${nextName}.` })
      break
    case 'warmup':
    case 'cooldown':
      out.push({ at: 0, beep: 'go', say: `${name(s.exercise_id)}.` })
      if (s.per_side) out.push({ at: Math.round(s.secs / 2), beep: 'go', say: 'Switch sides.' })
      break
    case 'breather':
      out.push({ at: 0, beep: 'done', say: `Breathe. ${s.round === plan.rounds - 1 ? 'Last round' : `Round ${s.round + 1} of ${plan.rounds}`} next.` })
      break
    case 'amrap': {
      const mins = s.secs / 60
      out.push({ at: 0, beep: 'go', say: `${plural(mins, 'minute')}. As many rounds as you can. Go.` })
      if (mins >= 4) out.push({ at: s.secs / 2, say: `Halfway. ${plural(mins / 2, 'minute')} left.` })
      out.push({ at: s.secs - 60, say: 'One minute left.' })
      break
    }
    case 'work': {
      const e = plan.exercises[s.ex]
      const n = reps ?? e.target
      if (e.unit === 'secs') {
        for (const p of holdParts({ ...e, target: n })) {
          if (p.kind === 'settle') out.push({ at: p.from, say: `${name(e.exercise_id)}. ${n} seconds${e.per_side ? ' each side' : ''}.` })
          if (p.kind === 'hold') out.push({ at: p.from, beep: 'go' })
          if (p.kind === 'switch') out.push({ at: p.from, beep: 'done', say: 'Switch sides.' })
          if (p.kind === 'rest') out.push({ at: p.from, beep: 'done', say: 'Rest.' })
        }
      } else {
        out.push({ at: 0, beep: 'go', say: `${name(e.exercise_id)}. ${n}${e.per_side ? ' each side' : ''}.` })
      }
      if (nextName && s.secs >= 40) out.push({ at: s.secs - 11, say: `${next?.kind === 'cooldown' ? 'Last one done. Cool down' : 'Next'}: ${nextName}.` })
      break
    }
  }
  if (s.kind === 'amrap') out.push(...count)
  else if (!(s.kind === 'work' && next === undefined)) out.push(...count)
  return out.sort((a, b) => a.at - b.at).map((c) => (c.say ? { ...c, say: cap(c.say) } : c))
}
