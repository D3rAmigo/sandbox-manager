import { describe, expect, it } from 'vitest'
import { accentFor, luminance, parseAccent } from '../src/shared/accent'

describe('parseAccent', () => {
  it('accepts the Electron format and a plain hex colour', () => {
    expect(parseAccent('0078D4FF')).toBe('#0078d4')
    expect(parseAccent('#0078d4')).toBe('#0078d4')
  })
  it('rejects everything else', () => {
    for (const bad of ['', 'red', '12345', '#12345g', null, undefined, 42, '0078d4ff00']) expect(parseAccent(bad)).toBeNull()
  })
})

describe('accentFor', () => {
  it('lightens the accent on dark surfaces', () => {
    const { accent } = accentFor('#0078d4', 'dark')
    expect(luminance(accent)).toBeGreaterThan(luminance('#0078d4'))
  })
  it('keeps a dark accent as it is on light surfaces', () => {
    expect(accentFor('#0067c0', 'light').accent).toBe('#0067c0')
  })
  it('darkens a very light accent on light surfaces', () => {
    expect(luminance(accentFor('#ffeb3b', 'light').accent)).toBeLessThanOrEqual(0.3)
  })
  it('picks readable text for the button', () => {
    expect(accentFor('#0078d4', 'light').fg).toBe('#ffffff')
    expect(accentFor('#ffeb3b', 'dark').fg).toBe('#001018')
  })
})
