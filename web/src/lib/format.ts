import type { Unit, Units } from './types'

const LB_PER_KG = 2.20462262185

export const kgToLb = (kg: number) => kg * LB_PER_KG
export const lbToKg = (lb: number) => lb / LB_PER_KG

/** Parses a typed weight ("80,5" or "80.5"); null when empty, invalid or not positive. */
export function parseWeight(s: string): number | null {
  const t = s.trim().replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(t)) return null
  const v = Number(t)
  return v > 0 ? v : null
}

export const toUnit = (kg: number, units: Units) => (units === 'lb' ? kgToLb(kg) : kg)

export const fmtWeight = (kg: number, units: Units) => `${toUnit(kg, units).toFixed(1)} ${units}`

export const fmtSets = (sets: number, target: number) => `${sets} × ${target}`

export function fmtTarget(sets: number, target: number, unit: Unit, perSide: boolean): string {
  return `${sets} × ${target}${unit === 'secs' ? ' s' : ''}${perSide ? ' / side' : ''}`
}

/** Reps (or seconds) for one round of a complex: "10", "5 / side". */
export function fmtReps(target: number, unit: Unit, perSide: boolean): string {
  return `${target}${unit === 'secs' ? ' s' : ''}${perSide ? ' / side' : ''}`
}

export function fmtDuration(secs: number): string {
  const s = Math.max(0, Math.round(secs))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const weekdayShort = (i: number) => DAYS[i]
export const weekdayLong = (i: number) => LONG[i]

/** "Mon 7 Dec" for a YYYY-MM-DD date. */
export function fmtDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
}

/** Local date as YYYY-MM-DD. */
export function localDate(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const fmtKg = (kg: number) => `${Math.round(kg).toLocaleString('en-US')} kg`
