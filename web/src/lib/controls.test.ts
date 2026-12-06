import { describe, expect, it } from 'vitest'
import { moveOn } from './controls'

describe('moveOn', () => {
  it('offers skip when no set is logged', () => {
    expect(moveOn(0, 3)).toBe('skip')
  })
  it('keeps partial sets: moving on early must not discard them', () => {
    expect(moveOn(2, 3)).toBe('early')
  })
  it('goes to next once every set is logged', () => {
    expect(moveOn(3, 3)).toBe('next')
  })
})
