import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseNotices, sourceUrl } from '../src/shared/notices'

const rule = '-'.repeat(78)

describe('parseNotices', () => {
  it('splits packages and skips the intro', () => {
    const text = [
      'Sandbox Manager 1.4.0 includes the following third-party software.',
      '',
      rule,
      'a@1.0.0  (MIT)',
      'git+https://github.com/x/a.git',
      '',
      'MIT text a',
      '',
      rule,
      'b@2.0.0  (ISC)',
      '',
      '',
      '(no license file in the package)',
      ''
    ].join('\r\n')
    expect(parseNotices(text)).toEqual([
      { id: 'a@1.0.0', license: 'MIT', source: 'git+https://github.com/x/a.git', text: 'MIT text a' },
      { id: 'b@2.0.0', license: 'ISC', source: '', text: '' }
    ])
  })

  it('keeps scoped names and license expressions', () => {
    const [e] = parseNotices(`intro\n${rule}\n@scope/pkg@1.2.3-beta.1  (MIT OR Apache-2.0)\nhttps://example.org\n\ntext\n`)
    expect(e).toMatchObject({ id: '@scope/pkg@1.2.3-beta.1', license: 'MIT OR Apache-2.0', source: 'https://example.org' })
  })

  it('reads the generated file of this project', () => {
    // The file is generated (npm run notices) and not in git; a fresh checkout such as CI has to make it first.
    const file = join(__dirname, '..', 'THIRD_PARTY_NOTICES.txt')
    if (!existsSync(file)) execFileSync(process.execPath, [join(__dirname, '..', 'scripts', 'notices.js')])
    const entries = parseNotices(readFileSync(file, 'utf8'))
    expect(entries.length).toBeGreaterThan(3)
    expect(entries.some((e) => e.id.startsWith('electron@'))).toBe(true)
    for (const e of entries) expect(e.id).toMatch(/.@\d/)
  })
})

describe('sourceUrl', () => {
  it.each([
    ['git+https://github.com/x/y.git', 'https://github.com/x/y'],
    ['git://github.com/lydell/node-pty.git', 'https://github.com/lydell/node-pty'],
    ['github:xtermjs/xterm.js', 'https://github.com/xtermjs/xterm.js'],
    ['https://react.dev/', 'https://react.dev/'],
    ['git+ssh://git@github.com/x/y.git', 'https://github.com/x/y'],
    ['ssh://example.org', null],
    ['', null],
    ['javascript:alert(1)', null]
  ])('%s', (input, expected) => {
    expect(sourceUrl(input)).toBe(expected)
  })
})
