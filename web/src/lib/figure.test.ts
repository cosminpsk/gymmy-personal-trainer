import { describe, expect, it } from 'vitest'
import { figure, glow, type Shape } from './figure'
import { MOVES } from './moves'

describe('glow', () => {
  it('scales with how hard the muscle works and how hard the moment is', () => {
    expect(glow(0, 1)).toBe(0)
    expect(glow(1, 1)).toBe(1)
    expect(glow(1, 0)).toBeGreaterThan(0) // a worked muscle never goes fully dark
    expect(glow(1, 0)).toBeLessThan(glow(1, 1))
    expect(glow(0.5, 1)).toBe(0.5)
  })
})

describe('figure', () => {
  const dl = MOVES['kb-deadlift']
  const muscles = { glutes: 1, hamstrings: 1, lower_back: 0.5 }

  it('draws a floor, a body and the bell', () => {
    const shapes = figure(dl, muscles, 0)
    expect(shapes.some((s) => s.k === 'floor')).toBe(true)
    expect(shapes.filter((s) => s.k === 'bell')).toHaveLength(1)
    expect(shapes.filter((s) => s.k === 'seg').length).toBeGreaterThanOrEqual(12)
  })

  it('tints worked body parts and leaves the rest plain', () => {
    const shapes = figure(dl, muscles, 0)
    const part = (id: string) => shapes.find((s): s is Extract<Shape, { id: string }> => 'id' in s && s.id === id)!
    expect(part('thighL').fill).toContain('#e11d48')
    expect(part('hip').fill).toContain('#e11d48')
    expect(part('foreL').fill).not.toContain('#e11d48')
  })

  it('draws a box when the move has one', () => {
    expect(figure(MOVES['box-goblet-squat'], {}, 0).some((s) => s.k === 'rect')).toBe(true)
    expect(figure(dl, {}, 0).some((s) => s.k === 'rect')).toBe(false)
  })
})
