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
export interface TimedMove { exercise_id: string; secs: number }
export interface Catalog {
  muscles: Muscle[]; exercises: Exercise[]
  phases: { id: string; name: string; blurb: string; sessions: number }[]
}

export interface PlannedExercise {
  slot_id: string; exercise_id: string; unit: Unit; per_side: boolean; maxed: boolean
  /** One set of `target` in each round; a round gives this move slot_secs. */
  sets: number; target: number; slot_secs: number; load_kg: number
}
export type Kind = 'strength' | 'practice' | 'complex' | 'walk'
export interface SessionPlan {
  template_id: string; name: string; kind: Kind; phase: string; blurb: string; est_minutes: number
  rounds: number; round_rest_secs: number
  /** Complexes: the time cap, and the rounds logged before. */
  amrap_mins?: number; best_rounds?: number; last_rounds?: number
  warmup: TimedMove[]; exercises: PlannedExercise[]; cooldown: TimedMove[]
  muscles: Record<string, number>
}

export interface Settings {
  units: Units; bell_kg: number; strength_days: number[]
  sound: boolean; voice: boolean; remind_at: string // "HH:MM", or "" for no reminder
  onboarded: boolean; offer_dismissed_week: string
}
export type SettingsPatch = Partial<Omit<Settings, 'onboarded' | 'offer_dismissed_week'>>
/** Where you are in the block (done of sessions) and in the whole plan. */
export interface PhaseStatus {
  phase: string; done: number; sessions: number; complete: boolean; final: boolean
  plan_done: number; plan_size: number
}
export interface WeekDay { date: string; weekday: number; planned: boolean; done: string[] }
export interface Offer { from: number; to: number; weekday: number }
export interface Today {
  date: string; settings: Settings
  phase: { id: string; name: string; blurb: string; started_on: string }
  status: PhaseStatus
  today: { kind: 'train' | 'easy'; done: string[] }
  plan: SessionPlan; short: SessionPlan; easy: SessionPlan; complexes: SessionPlan[]
  week: WeekDay[]; active: number; target: number; walk_mins: number
  streak_weeks: number; offer: Offer | null
}

export interface ExercisePayload {
  slot_id: string; exercise_id: string; unit: Unit; per_side: boolean
  target_sets: number; target: number; load_kg: number; sets: number[]; rating: Rating | ''
}
export interface SessionPayload {
  client_id: string; date: string; kind: Kind; template_id: string; phase: string
  started_at: string; finished_at: string; notes: string
  exercises: ExercisePayload[]
}
export interface Change {
  exercise_id: string; unit: Unit; per_side: boolean; from_target: number; to_target: number
  mastered: boolean; next_exercise_id: string
}
export interface SessionSaved { id: number; changes: Change[]; phase_complete_now: boolean }

export interface SessionSummary {
  id: number; date: string; kind: string; template_id: string; name: string
  exercises: number; total_reps: number; volume_kg: number; minutes: number; finished_at: string
}
export interface SessionDetail extends SessionPayload {
  id: number; name: string
  /** Workouts from before the one-bell plan could end with a finisher. */
  finisher?: { rounds_planned: number; rounds_done: number } | null
}

export interface BodyMetric {
  id: number; measured_at: string; weight_kg: number | null; waist_cm: number | null
  fat_pct: number | null; impedance: number | null; source: 'manual' | 'scale'; external_id: string | null
}
export interface BodyInput {
  measured_at?: string; weight?: number; waist?: number; unit: Units
}
export interface Progress {
  status: PhaseStatus
  weeks: { week_start: string; sessions: number; volume_kg: number; reps: number; walk_mins: number }[]
  bests: { exercise_id: string; unit: Unit; per_side: boolean; best_set: number; best_total: number; last_date: string; sessions: number }[]
  muscles_week: Record<string, number>
  streak_weeks: number
  totals: { sessions: number; walk_mins: number; volume_kg: number }
}
