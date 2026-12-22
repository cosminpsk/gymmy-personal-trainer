import type { SessionPlan } from './types'

/** A small strength plan used by tests. */
export const testPlan = (): SessionPlan => ({
  template_id: 'foundation-a', name: 'Foundation A', kind: 'strength', phase: 'foundation', est_minutes: 30,
  warmup: [{ exercise_id: 'halo', prescription: '5 each way' }],
  exercises: [
    { slot_id: 'hinge', exercise_id: 'kb-deadlift', unit: 'reps', per_side: false, maxed: false, sets: 3, target: 8, rest_secs: 90, load_kg: 12 },
    { slot_id: 'carry', exercise_id: 'suitcase-carry', unit: 'secs', per_side: true, maxed: false, sets: 2, target: 20, rest_secs: 60, load_kg: 12 },
  ],
  finisher: { id: 'bw-circuit', name: 'Bodyweight circuit', format: 'circuit', exercise_ids: ['bodyweight-squat'], notes: ['10 reps'], level: 0, levels: 4, rounds: 2, work_secs: 0, rest_secs: 60 },
  muscles: { glutes: 1 },
})

/** A two-move complex: 20 minutes, as many rounds as possible. */
export const testComplex = (): SessionPlan => ({
  template_id: 'ajax-complex', name: 'Ajax complex', kind: 'complex', phase: '', est_minutes: 25, amrap_mins: 20,
  warmup: [{ exercise_id: 'halo', prescription: '5 each way' }],
  exercises: [
    { slot_id: 'clean', exercise_id: 'one-arm-clean', unit: 'reps', per_side: true, maxed: false, sets: 1, target: 5, rest_secs: 0, load_kg: 12 },
    { slot_id: 'push-up', exercise_id: 'push-up', unit: 'reps', per_side: false, maxed: false, sets: 1, target: 5, rest_secs: 0, load_kg: 0 },
  ],
  finisher: null,
  muscles: { glutes: 1 },
})

export function memoryStorage() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  }
}
