import { describe, expect, it } from 'vitest'
import { terminalText } from '../src/renderer/src/termtext'

const term = (rows: [string, boolean?][], selection = '') => ({
  hasSelection: () => selection !== '',
  getSelection: () => selection,
  buffer: { active: { length: rows.length, getLine: (i: number) => (rows[i] ? { isWrapped: !!rows[i][1], translateToString: () => rows[i][0] } : undefined) } }
})

describe('terminalText', () => {
  it('takes the selection when there is one', () => {
    expect(terminalText(term([['a']], 'sel'))).toEqual({ text: 'sel', selection: true })
  })

  it('takes the whole output otherwise, without trailing blank lines', () => {
    expect(terminalText(term([['one'], ['two'], [''], ['']]))).toEqual({ text: 'one\ntwo', selection: false })
  })

  it('joins lines that were only wrapped by the terminal width', () => {
    expect(terminalText(term([['long line that '], ['continues', true], ['next']])).text).toBe('long line that continues\nnext')
  })

  it('is empty for an empty terminal', () => {
    expect(terminalText(term([[''], ['']])).text).toBe('')
  })
})
