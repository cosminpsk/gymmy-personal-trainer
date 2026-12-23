import type { SessionPlan } from './types'

/** A small two-round workout used by tests. */
export const testPlan = (): SessionPlan => ({
  template_id: 'base-a', name: 'Legs & push', kind: 'strength', phase: 'foundation', blurb: '', est_minutes: 7,
  rounds: 2, round_rest_secs: 30,
  warmup: [{ exercise_id: 'halo', secs: 30 }],
  exercises: [
    { slot_id: 'hinge', exercise_id: 'kb-deadlift', unit: 'reps', per_side: false, maxed: false, sets: 2, target: 8, slot_secs: 60, load_kg: 12 },
    { slot_id: 'carry', exercise_id: 'suitcase-carry', unit: 'secs', per_side: true, maxed: false, sets: 2, target: 20, slot_secs: 60, load_kg: 12 },
  ],
  cooldown: [{ exercise_id: 'hip-flexor-stretch', secs: 60 }],
  muscles: { glutes: 1 },
})

/** A two-move complex: 20 minutes, as many rounds as possible. */
export const testComplex = (): SessionPlan => ({
  template_id: 'ajax-complex', name: 'Ajax complex', kind: 'complex', phase: '', blurb: '', est_minutes: 25, amrap_mins: 20,
  rounds: 1, round_rest_secs: 0, warmup: [], cooldown: [],
  exercises: [
    { slot_id: 'clean', exercise_id: 'one-arm-clean', unit: 'reps', per_side: true, maxed: false, sets: 1, target: 5, slot_secs: 0, load_kg: 12 },
    { slot_id: 'push-up', exercise_id: 'push-up', unit: 'reps', per_side: false, maxed: false, sets: 1, target: 5, slot_secs: 0, load_kg: 0 },
  ],
  muscles: { glutes: 1 },
})

/** Which test moves are done one side at a time. */
export const testPerSide = (id: string) => ['suitcase-carry', 'hip-flexor-stretch', 'one-arm-clean'].includes(id)

export function memoryStorage() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  }
}
