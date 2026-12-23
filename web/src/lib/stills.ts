// Pictures of every exercise's key poses, rendered from the 3D moves by
// dev/stills.mjs into public/moves.
import counts from './stills.json'

const n = (id: string) => (counts as Record<string, number>)[id] ?? 0

/** Every key pose in order; empty if there are no pictures. */
export const stills = (id: string): string[] => Array.from({ length: n(id) }, (_, i) => `/moves/${id}-${i}.webp`)

/** The one picture that says which exercise it is: the last key pose, where the work is. */
export const thumb = (id: string): string => (n(id) ? `/moves/${id}-${n(id) - 1}.webp` : '')
