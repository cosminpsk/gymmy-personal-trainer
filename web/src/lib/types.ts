// TypeScript mirrors of the server's JSON (internal/api, internal/programme, internal/catalog).

export type Unit = 'reps' | 'secs'
export type Rating = 'easy' | 'ok' | 'hard'
export type Units = 'kg' | 'lb'

export interface Muscle { id: string; name: string; view: 'front' | 'back' | 'both' }
export interface Exercise {
  id: string; name: string; pattern: string; primary: string[]; secondary: string[]
  load: 'kb' | 'bodyweight'; per_side: boolean; steps: string[]; cues: string[]; mistakes: string[]
  easier: string; harder: string; video: string
}
export interface WarmupItem { exercise_id: string; prescription: string }
export interface Catalog {
  muscles: Muscle[]; exercises: Exercise[]; warmup: WarmupItem[]
  phases: { id: string; name: string }[]
  finishers: { id: string; name: string }[]
}

export interface PlannedExercise {
  slot_id: string; exercise_id: string; unit: Unit; per_side: boolean; maxed: boolean
  sets: number; target: number; rest_secs: number; load_kg: number
}
export interface PlannedFinisher {
  id: string; name: string; format: 'intervals' | 'circuit'; exercise_ids: string[]; notes: string[] | null
  level: number; levels: number; rounds: number; work_secs: number; rest_secs: number
}
export type Kind = 'strength' | 'practice' | 'complex'
export interface SessionPlan {
  template_id: string; name: string; kind: Kind; phase: string; est_minutes: number
  /** Complexes: the time cap, and the rounds logged before. */
  amrap_mins?: number; best_rounds?: number; last_rounds?: number
  warmup: WarmupItem[] | null; exercises: PlannedExercise[]; finisher: PlannedFinisher | null
  muscles: Record<string, number>
}

export interface Settings {
  units: Units; bell_kg: number; strength_days: number[]; practice_days: number[]
  sound: boolean; onboarded: boolean; offer_dismissed_week: string
}
export interface BenchmarkStatus { label: string; met: boolean; best: string }
export interface GateStatus {
  phase: string; sessions: number; min_sessions: number; days: number; min_days: number
  benchmarks: BenchmarkStatus[]; met: boolean; final: boolean
}
export interface WeekDay { date: string; weekday: number; planned: '' | 'strength' | 'practice'; done: string[] }
export interface Offer { from: number; to: number; weekday: number; adds: 'practice' | 'strength' }
export interface Today {
  date: string; settings: Settings
  phase: { id: string; name: string; week: number; started_on: string }
  gate: GateStatus; phase_complete: boolean
  today: { kind: 'strength' | 'rest'; done: string[] }
  plan: SessionPlan; practice: SessionPlan; complexes: SessionPlan[]; week: WeekDay[]; target: number
  streak_weeks: number; offer: Offer | null; swing_unlocked: boolean
}

export interface ExercisePayload {
  slot_id: string; exercise_id: string; unit: Unit; per_side: boolean
  target_sets: number; target: number; load_kg: number; sets: number[]; rating: Rating | ''
}
export interface FinisherPayload {
  finisher_id: string; level: number; rounds_planned: number; rounds_done: number; rating: Rating | ''
}
export interface SessionPayload {
  client_id: string; date: string; kind: Kind; template_id: string; phase: string
  started_at: string; finished_at: string; notes: string
  exercises: ExercisePayload[]; finisher: FinisherPayload | null
}
export interface Change {
  exercise_id: string; unit: Unit; per_side: boolean; from_sets: number; from_target: number
  to_sets: number; to_target: number; mastered: boolean; next_exercise_id: string
}
export interface SessionSaved { id: number; changes: Change[]; swing_unlocked_now: boolean; phase_complete_now: boolean }

export interface SessionSummary {
  id: number; date: string; kind: string; template_id: string; name: string
  exercises: number; total_reps: number; volume_kg: number; finished_at: string
}
export interface SessionDetail extends SessionPayload { id: number; name: string }

export interface BodyMetric {
  id: number; measured_at: string; weight_kg: number | null; waist_cm: number | null
  fat_pct: number | null; impedance: number | null; source: 'manual' | 'scale'; external_id: string | null
}
export interface BodyInput {
  measured_at?: string; weight?: number; waist?: number; unit: Units
}
export interface Progress {
  gate: GateStatus
  weeks: { week_start: string; sessions: number; volume_kg: number; reps: number }[]
  bests: { exercise_id: string; unit: Unit; per_side: boolean; best_set: number; best_total: number; last_date: string; sessions: number }[]
  muscles_week: Record<string, number>
  streak_weeks: number
  totals: { sessions: number; volume_kg: number }
}
