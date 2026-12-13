import { describe, expect, it } from 'vitest'
import { baseDomain, groupHosts, groupRule, hostOnly } from '../src/shared/hostgroup'

const e = (host: string, count = 1, last_seen = '2026-12-13T10:00:00Z', sandbox_id = 's1') => ({ sandbox_id, host, count, last_seen, reason: 'no rule' })

describe('host grouping', () => {
  it('strips ports and finds the domain', () => {
    expect(hostOnly('Example.com:443')).toBe('example.com')
    expect(baseDomain('a.b.mozilla.com:443')).toBe('mozilla.com')
    expect(baseDomain('mozilla.com')).toBe('mozilla.com')
    expect(baseDomain('bbc.co.uk')).toBe('bbc.co.uk')
    expect(baseDomain('www.news.bbc.co.uk')).toBe('bbc.co.uk')
    expect(baseDomain('localhost')).toBe('localhost')
  })
  it('keeps IP addresses whole', () => {
    expect(baseDomain('10.0.0.5:8080')).toBe('10.0.0.5')
    expect(baseDomain('[::1]:80')).toBe('[::1]')
  })
  it('bundles by domain and sandbox, adds counts, keeps the newest time', () => {
    const g = groupHosts([
      e('a.mozilla.com', 2, '2026-12-13T10:00:00Z'),
      e('b.mozilla.com', 3, '2026-12-13T11:00:00Z'),
      e('x.org'),
      e('a.mozilla.com', 1, '2026-12-13T09:00:00Z', 's2')
    ])
    expect(g.map((x) => [x.domain, x.sandbox_id, x.count, x.entries.length])).toEqual([
      ['mozilla.com', 's1', 5, 2],
      ['x.org', 's1', 1, 1],
      ['mozilla.com', 's2', 1, 1]
    ])
    expect(g[0].last_seen).toBe('2026-12-13T11:00:00Z')
  })
  it('builds the rule for a group', () => {
    expect(groupRule(groupHosts([e('a.mozilla.com'), e('mozilla.com')])[0])).toBe('mozilla.com,**.mozilla.com')
    expect(groupRule(groupHosts([e('example.com')])[0])).toBe('example.com')
    expect(groupRule(groupHosts([e('a.mozilla.com:443'), e('b.mozilla.com:443'), e('c.mozilla.com:80')])[0])).toBe(
      'mozilla.com:443,**.mozilla.com:443,mozilla.com:80,**.mozilla.com:80'
    )
    expect(groupRule(groupHosts([e('a.example.com')])[0])).toBe('example.com,**.example.com')
    expect(groupRule(groupHosts([e('10.0.0.5:80'), e('10.0.0.5:443')])[0])).toBe('10.0.0.5:80,10.0.0.5:443')
  })
})
