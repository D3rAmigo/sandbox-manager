/** The slice of an xterm Terminal that terminalText reads (so it can be tested without a browser). */
interface TermLike {
  hasSelection(): boolean
  getSelection(): string
  buffer: { active: { length: number; getLine(i: number): { isWrapped: boolean; translateToString(trimRight?: boolean): string } | undefined } }
}

/**
 * The text to copy: the selection if there is one, otherwise the whole output including the scrollback.
 * Works even when the program in the terminal has taken over the mouse (so no selection can be made).
 */
export function terminalText(term: TermLike): { text: string; selection: boolean } {
  if (term.hasSelection()) return { text: term.getSelection(), selection: true }
  const buf = term.buffer.active
  const lines: string[] = []
  for (let i = 0; i < buf.length; i++) {
    const line = buf.getLine(i)
    if (!line) continue
    const s = line.translateToString(true)
    // A line that only continues the previous one (wrapped by the terminal width) is joined back.
    if (line.isWrapped && lines.length) lines[lines.length - 1] += s
    else lines.push(s)
  }
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop()
  return { text: lines.join('\n'), selection: false }
}
