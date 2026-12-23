import { describe, expect, it } from 'vitest'
import { fmtDuration, fmtReps, fmtWeight, kgToLb, lbToKg, parseWeight, weekdayShort } from './format'

describe('parseWeight', () => {
  it('accepts a comma decimal', () => expect(parseWeight('80,5')).toBe(80.5))
  it('accepts a dot decimal and trims', () => expect(parseWeight(' 80.5 ')).toBe(80.5))
  it('rejects empty', () => expect(parseWeight('')).toBeNull())
  it('rejects negative', () => expect(parseWeight('-3')).toBeNull())
  it('rejects zero and junk', () => {
    expect(parseWeight('0')).toBeNull()
    expect(parseWeight('eighty')).toBeNull()
    expect(parseWeight('80kg')).toBeNull()
  })
})

describe('units', () => {
  it('round-trips lb and kg within 0.05', () => {
    expect(Math.abs(lbToKg(kgToLb(80)) - 80)).toBeLessThan(0.05)
    expect(Math.abs(lbToKg(176.4) - 80)).toBeLessThan(0.05)
  })
  it('formats weight in the chosen unit with one decimal', () => {
    expect(fmtWeight(80, 'kg')).toBe('80.0 kg')
    expect(fmtWeight(80, 'lb')).toBe('176.4 lb')
  })
})

describe('fmtReps', () => {
  it('formats reps, sides and seconds', () => {
    expect(fmtReps(10, 'reps', false)).toBe('10')
    expect(fmtReps(5, 'reps', true)).toBe('5 / side')
    expect(fmtReps(30, 'secs', false)).toBe('30 s')
  })
})

describe('fmtDuration', () => {
  it('pads seconds', () => expect(fmtDuration(65)).toBe('1:05'))
  it('handles zero and negatives', () => {
    expect(fmtDuration(0)).toBe('0:00')
    expect(fmtDuration(-4)).toBe('0:00')
  })
})

describe('weekdayShort', () => {
  it('starts the week on Monday', () => {
    expect(weekdayShort(0)).toBe('Mon')
    expect(weekdayShort(6)).toBe('Sun')
  })
})
