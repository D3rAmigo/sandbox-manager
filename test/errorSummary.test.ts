import { describe, expect, it } from 'vitest'
import { errorSummary } from '../src/shared/errorSummary'

describe('errorSummary', () => {
  it('shows name and message of an Error, without the stack', () => {
    const e = new TypeError('x is undefined')
    expect(errorSummary(e)).toBe('TypeError: x is undefined')
  })
  it('keeps only the first line', () => {
    expect(errorSummary(new Error('first\nsecond'))).toBe('Error: first')
  })
  it('falls back to the name when the message is empty', () => {
    expect(errorSummary(new RangeError(''))).toBe('RangeError')
  })
  it('handles values that are not errors', () => {
    expect(errorSummary('boom')).toBe('boom')
    expect(errorSummary(null)).toBe('Error')
    expect(errorSummary(undefined)).toBe('Error')
    expect(errorSummary({})).toBe('[object Object]')
  })
  it('cuts very long messages', () => {
    const s = errorSummary(new Error('a'.repeat(500)))
    expect(s.length).toBe(200)
    expect(s.endsWith('...')).toBe(true)
  })
})
