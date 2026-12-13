import type { PolicyLogEntry } from './types'

/** Second-level labels under a two-letter country code (co.uk, com.au, …): the domain then has three labels. */
const SECOND_LEVEL = new Set(['co', 'com', 'org', 'net', 'gov', 'edu', 'ac'])

/** The host without a port. */
export function hostOnly(host: string): string {
  const h = host.trim().toLowerCase()
  if (h.startsWith('[')) return h.slice(0, h.indexOf(']') + 1)
  return /^[^:]+:\d+$/.test(h) ? h.slice(0, h.lastIndexOf(':')) : h
}

/** The domain a host belongs to (`a.b.mozilla.com` → `mozilla.com`); IP addresses and short names stay as they are. */
export function baseDomain(host: string): string {
  const h = hostOnly(host)
  if (h.startsWith('[') || /^\d{1,3}(\.\d{1,3}){3}$/.test(h)) return h
  const labels = h.split('.').filter(Boolean)
  if (labels.length <= 2) return h
  const n = labels[labels.length - 1].length === 2 && SECOND_LEVEL.has(labels[labels.length - 2]) ? 3 : 2
  return labels.slice(-n).join('.')
}

export interface HostGroup {
  key: string
  sandbox_id: string
  domain: string
  entries: PolicyLogEntry[]
  count: number
  last_seen?: string
  reason?: string
}

/** Bundles log entries of one sandbox by domain, in the order the domains first appear. */
export function groupHosts(entries: PolicyLogEntry[]): HostGroup[] {
  const groups = new Map<string, HostGroup>()
  for (const e of entries) {
    const domain = baseDomain(e.host)
    const key = `${e.sandbox_id}\u0000${domain}`
    let g = groups.get(key)
    if (!g) {
      g = { key, sandbox_id: e.sandbox_id, domain, entries: [], count: 0, reason: e.reason }
      groups.set(key, g)
    }
    g.entries.push(e)
    g.count += e.count ?? 0
    if (e.last_seen && (!g.last_seen || Date.parse(e.last_seen) > Date.parse(g.last_seen))) g.last_seen = e.last_seen
  }
  return [...groups.values()]
}

/** The rule that lets a whole group through: the domain and everything below it, on the ports seen (no wildcard for IP addresses and single-label names). */
export function groupRule(g: HostGroup): string {
  const hosts = [...new Set(g.entries.map((e) => e.host.trim().toLowerCase()))]
  if (!g.domain.includes('.') || g.domain.startsWith('[') || /^\d/.test(g.domain)) return hosts.join(',')
  if (hosts.length === 1 && hosts[0] === g.domain) return g.domain
  const ports = [...new Set(hosts.map((h) => h.slice(hostOnly(h).length)))]
  return ports.flatMap((p) => [`${g.domain}${p}`, `**.${g.domain}${p}`]).join(',')
}
