// Reads what `sbx df` prints, so the Storage page can draw bars instead of showing raw text.

export interface StorageRow {
  /** The row name as sbx prints it, e.g. "Containers" or "Local Volumes". */
  type: string
  total: string
  active: string
  /** Bytes, or null when sbx says "unknown" (or prints a dash). */
  size: number | null
  reclaimable: number | null
  /** The share sbx prints in brackets, 0 to 100. */
  reclaimablePercent: number | null
}

export interface StorageSandbox {
  name: string
  state: string
  /** Bytes the sandbox's own layer takes; null when sbx did not report it. */
  size: number | null
}

const UNITS: Record<string, number> = { b: 1, kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12, kib: 1024, mib: 1024 ** 2, gib: 1024 ** 3, tib: 1024 ** 4 }

/** "6.82 GB", "124.1MB", "59.93kB", "0B" to bytes; "unknown", "-" and anything else to null. */
export function parseSize(text: string): number | null {
  const m = /^\s*([\d.]+)\s*([a-z]+)\s*$/i.exec(text)
  if (!m) return null
  const unit = UNITS[m[2].toLowerCase()]
  const n = Number(m[1])
  return unit && Number.isFinite(n) ? Math.round(n * unit) : null
}

/** Bytes as "6.8 GB" (decimal units, like sbx). */
export function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`
  const units = ['kB', 'MB', 'GB', 'TB']
  let v = bytes
  let i = -1
  while (v >= 1000 && i < units.length - 1) {
    v /= 1000
    i++
  }
  return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${units[i]}`
}

/** The summary table at the top of `sbx df`: TYPE TOTAL ACTIVE SIZE RECLAIMABLE. Rows of other tables are ignored. */
export function parseDf(text: string): StorageRow[] {
  const lines = text.split(/\r?\n/)
  const head = lines.findIndex((l) => /^TYPE\s{2,}TOTAL\s{2,}ACTIVE\s{2,}SIZE\s{2,}RECLAIMABLE/.test(l))
  if (head < 0) return []
  const rows: StorageRow[] = []
  for (const line of lines.slice(head + 1)) {
    if (!line.trim()) break
    const cols = line.trim().split(/\s{2,}/)
    if (cols.length < 5) continue
    const [type, total, active, size, rest] = cols
    const m = /^(.*?)(?:\s*\((\d+)%\))?$/.exec(rest)
    rows.push({
      type,
      total,
      active,
      size: parseSize(size),
      reclaimable: parseSize(m?.[1] ?? ''),
      reclaimablePercent: m?.[2] ? Number(m[2]) : null
    })
  }
  return rows
}

/** The containers (= sandboxes) of `sbx df --format json`. */
export function parseDfSandboxes(json: string): StorageSandbox[] {
  try {
    const data = JSON.parse(json) as { containers?: { name?: unknown; state?: unknown; size?: unknown }[] }
    if (!Array.isArray(data.containers)) return []
    return data.containers
      .filter((c) => typeof c.name === 'string')
      .map((c) => ({
        name: c.name as string,
        state: typeof c.state === 'string' ? c.state : '',
        size: typeof c.size === 'number' && c.size >= 0 ? c.size : null
      }))
  } catch {
    return []
  }
}
