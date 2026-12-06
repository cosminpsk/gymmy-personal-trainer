import { describe, expect, it } from 'vitest'
import { remaining } from './timer'

describe('remaining', () => {
  it('countdown survives background', () => {
    const endAt = 1_000_000
    expect(remaining(endAt, endAt - 30_000)).toBe(30)
    expect(remaining(endAt, endAt - 29_100)).toBe(30) // rounds up
    expect(remaining(endAt, endAt + 5)).toBe(0)
    expect(remaining(endAt, endAt + 600_000)).toBe(0) // locked for ten minutes
  })
})
