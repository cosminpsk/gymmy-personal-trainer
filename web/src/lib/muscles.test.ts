import { describe, expect, it } from 'vitest'
import catalog from '../../../internal/catalog/catalog.json'
import { BACK, FRONT, mirror } from '../components/bodymap-paths'
import { MUSCLE_IDS, colourFor, fromExercise, normalise } from './muscles'

describe('body map regions', () => {
  it('every catalog muscle has front or back paths', () => {
    expect([...MUSCLE_IDS].sort()).toEqual(catalog.muscles.map((m) => m.id).sort())
    for (const m of catalog.muscles) {
      if (m.view === 'front' || m.view === 'both') expect(FRONT[m.id]?.length, `${m.id} front`).toBeGreaterThan(0)
      if (m.view === 'back' || m.view === 'both') expect(BACK[m.id]?.length, `${m.id} back`).toBeGreaterThan(0)
    }
  })

  it('mirror flips x around the centre line and keeps y', () => {
    expect(mirror('M 60 74 C 52 74 44 80 41 92 L 100 10 Z')).toBe('M 140 74 C 148 74 156 80 159 92 L 100 10 Z')
  })
})

describe('muscle intensities', () => {
  it('fromExercise weights primary 1 secondary 0.5', () => {
    expect(fromExercise({ primary: ['glutes', 'hamstrings'], secondary: ['lower_back'] })).toEqual({ glutes: 1, hamstrings: 1, lower_back: 0.5 })
  })

  it('normalise scales max to 1 and keeps zeros', () => {
    expect(normalise({ glutes: 6, quads: 3, abs: 0 })).toEqual({ glutes: 1, quads: 0.5, abs: 0 })
    expect(normalise({})).toEqual({})
  })

  it('colourFor goes from idle to full effort red', () => {
    expect(colourFor(0)).toBe('var(--muscle-idle)')
    expect(colourFor(1)).toBe('#e11d48')
    expect(colourFor(0.5)).toContain('color-mix')
  })
})
