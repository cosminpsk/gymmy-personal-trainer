export const MUSCLE_IDS = [
  'chest', 'front_delts', 'side_delts', 'rear_delts', 'biceps', 'triceps', 'forearms', 'abs', 'obliques',
  'traps', 'lats_upper_back', 'lower_back', 'glutes', 'hip_flexors', 'quads', 'adductors', 'hamstrings', 'calves',
] as const

/** Primary muscles count 1, secondary 0.5. */
export function fromExercise(ex: { primary: string[]; secondary: string[] }): Record<string, number> {
  const out: Record<string, number> = {}
  for (const m of ex.secondary) out[m] = 0.5
  for (const m of ex.primary) out[m] = 1
  return out
}

/** Scales values so the largest is 1. */
export function normalise(map: Record<string, number>): Record<string, number> {
  const top = Math.max(0, ...Object.values(map))
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(map)) out[k] = top > 0 ? Math.round((v / top) * 1000) / 1000 : 0
  return out
}

/** Fill colour for an intensity between 0 (not worked) and 1 (primary). */
export function colourFor(intensity: number): string {
  if (intensity <= 0) return 'var(--muscle-idle)'
  if (intensity >= 1) return '#e11d48'
  const pct = Math.round(30 + 60 * intensity)
  return `color-mix(in srgb, #e11d48 ${pct}%, #39414c)`
}
