/** Turns the system accent colour into colours the app can use on its dark or light surfaces. */

/** `RRGGBBAA` (what Electron returns) or `#RRGGBB` to `#rrggbb`; anything else gives null. */
export function parseAccent(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const m = /^#?([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(raw.trim())
  return m ? `#${m[1].toLowerCase()}` : null
}

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
}

function toHex(c: [number, number, number]): string {
  return `#${c
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`
}

/** Mixes `hex` towards `target` by `amount` (0 = unchanged, 1 = target). */
function mix(hex: string, target: [number, number, number], amount: number): string {
  const c = rgb(hex)
  return toHex(c.map((v, i) => v + (target[i] - v) * amount) as [number, number, number])
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * Windows lightens the accent on dark surfaces and darkens it on light ones so that text and focus rings stay readable.
 * `fg` is the text colour on a filled accent button.
 */
export function accentFor(hex: string, theme: 'dark' | 'light'): { accent: string; fg: string } {
  let accent = theme === 'dark' ? mix(hex, [255, 255, 255], 0.3) : hex
  // On white a very light accent (yellow) would vanish: darken it until it has enough contrast.
  if (theme === 'light') for (let i = 0; i < 6 && luminance(accent) > 0.3; i++) accent = mix(accent, [0, 0, 0], 0.18)
  return { accent, fg: luminance(accent) > 0.4 ? '#001018' : '#ffffff' }
}
