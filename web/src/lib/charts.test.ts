import { describe, expect, it } from 'vitest'
import { linePath, niceTicks, scaleLinear } from './charts'

describe('scaleLinear', () => {
  it('maps endpoints and midpoints', () => {
    const s = scaleLinear([10, 20], [0, 100])
    expect(s(10)).toBe(0)
    expect(s(20)).toBe(100)
    expect(s(15)).toBe(50)
  })
  it('supports an inverted range (SVG y grows downward)', () => {
    const s = scaleLinear([0, 10], [200, 0])
    expect(s(0)).toBe(200)
    expect(s(10)).toBe(0)
  })
  it('maps a flat domain to the middle of the range', () => {
    expect(scaleLinear([5, 5], [0, 100])(5)).toBe(50)
  })
})

describe('niceTicks', () => {
  it('returns round, ascending values covering the range', () => {
    const t = niceTicks(78.2, 84.9, 4)
    expect(t[0]).toBeLessThanOrEqual(78.2)
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(84.9)
    for (let i = 1; i < t.length; i++) expect(t[i]).toBeGreaterThan(t[i - 1])
    const step = t[1] - t[0]
    expect([1, 2, 2.5, 5, 10]).toContain(step)
    t.forEach((v) => expect(Number.isInteger(v / step)).toBe(true))
  })
  it('handles a zero-width range', () => {
    const t = niceTicks(80, 80, 4)
    expect(t.length).toBeGreaterThanOrEqual(2)
    expect(t[0]).toBeLessThanOrEqual(80)
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(80)
  })
  it('starts at zero for counts', () => {
    expect(niceTicks(0, 7, 4)).toEqual([0, 2, 4, 6, 8])
  })
})

describe('linePath', () => {
  it('draws M then L segments', () => {
    const d = linePath([
      { x: 0, y: 10 },
      { x: 5, y: 20 },
      { x: 10, y: 15 },
    ])
    expect(d.startsWith('M0,10')).toBe(true)
    expect(d.match(/L/g)?.length).toBe(2)
  })
  it('is empty for no points', () => {
    expect(linePath([])).toBe('')
  })
})
