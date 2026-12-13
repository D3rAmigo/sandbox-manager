import { formatBytes, parseDf, parseDfSandboxes, parseSize } from '@shared/storage'
import { describe, expect, it } from 'vitest'

describe('parseSize', () => {
  it.each([
    ['6.82 GB', 6.82e9],
    ['124.1MB', 124.1e6],
    ['59.93kB', 59930],
    ['0B', 0],
    ['842 MB', 842e6]
  ])('%s', (text, bytes) => expect(parseSize(text)).toBe(bytes))
  it.each(['unknown', '-', '', '12', 'GB'])('reads %j as unknown', (text) => expect(parseSize(text)).toBeNull())
})

describe('formatBytes', () => {
  it.each([
    [0, '0 B'],
    [999, '999 B'],
    [124_100_000, '124 MB'],
    [6_820_000_000, '6.82 GB'],
    [10_290_000, '10.3 MB']
  ])('%d', (bytes, text) => expect(formatBytes(bytes)).toBe(text))
})

describe('parseDf', () => {
  it('reads the summary rows, including unknown values and names with spaces', () => {
    const text = [
      'TYPE                 TOTAL   ACTIVE   SIZE      RECLAIMABLE',
      'Images               4       1        unknown   unknown',
      'Containers           1       0        124.1MB   124.1MB (100%)',
      'Local Volumes        1       1        10.29MB   0B (0%)',
      'Kit Registry Cache   -       -        0B        0B (0%)',
      '',
      'Images space usage',
      'REPOSITORY   TAG'
    ].join('\n')
    expect(parseDf(text)).toEqual([
      { type: 'Images', total: '4', active: '1', size: null, reclaimable: null, reclaimablePercent: null },
      { type: 'Containers', total: '1', active: '0', size: 124.1e6, reclaimable: 124.1e6, reclaimablePercent: 100 },
      { type: 'Local Volumes', total: '1', active: '1', size: 10.29e6, reclaimable: 0, reclaimablePercent: 0 },
      { type: 'Kit Registry Cache', total: '-', active: '-', size: 0, reclaimable: 0, reclaimablePercent: 0 }
    ])
  })
  it('returns nothing for text it does not know', () => {
    expect(parseDf('something else')).toEqual([])
    expect(parseDf('')).toEqual([])
  })
})

describe('parseDfSandboxes', () => {
  it('takes name, state and size of the containers', () => {
    const json = JSON.stringify({ containers: [{ name: 'webshop', state: 'stopped', size: 124059648 }, { name: 'x', state: 'running' }, { size: 1 }] })
    expect(parseDfSandboxes(json)).toEqual([
      { name: 'webshop', state: 'stopped', size: 124059648 },
      { name: 'x', state: 'running', size: null }
    ])
  })
  it('survives broken input', () => {
    expect(parseDfSandboxes('not json')).toEqual([])
    expect(parseDfSandboxes('{}')).toEqual([])
  })
})
