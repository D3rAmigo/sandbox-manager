import type { CmdResult, PortMapping } from '@shared/types'
import { dateLocale, t } from './i18n'

export const api = window.sbxm

export function fmtDate(iso?: string): string {
  if (!iso) return '–'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString(dateLocale(), { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(dateLocale())
}

export function fmtRelative(iso?: string): string {
  if (!iso) return '–'
  const d = new Date(iso).getTime()
  if (Number.isNaN(d)) return iso
  const s = Math.round((Date.now() - d) / 1000)
  if (s < 45) return t('time.justNow')
  const m = Math.round(s / 60)
  if (m < 60) return t('time.minutesAgo', { n: m })
  const h = Math.round(m / 60)
  if (h < 24) return t('time.hoursAgo', { n: h })
  const days = Math.round(h / 24)
  if (days < 30) return days === 1 ? t('time.dayAgo') : t('time.daysAgo', { n: days })
  return fmtDate(iso)
}

export function portLabel(p: PortMapping): string {
  const host = p.host_port ? `${p.host_ip && p.host_ip !== '127.0.0.1' ? `${p.host_ip}:` : ''}${p.host_port}` : '–'
  return `${host} → ${p.sandbox_port}${p.protocol ? `/${p.protocol}` : ''}`
}

/** The spec that removes exactly this mapping with `sbx port unpublish`. */
export function portSpecOf(p: PortMapping): string {
  const proto = p.protocol && p.protocol !== 'tcp4' ? `/${p.protocol}` : ''
  return p.host_port ? `${p.host_port}:${p.sandbox_port}${proto}` : `${p.sandbox_port}${proto}`
}

export function resultText(r: CmdResult): string {
  return (r.stderr || r.stdout || r.error || (r.ok ? 'OK' : t('common.exitCode', { code: String(r.code) }))).trim()
}

/** Shortens the home folder (C:\Users\<name>, /Users/<name>, /home/<name>) to ~ for display. */
export function shortPath(p: string): string {
  return p.replace(/^C:\\Users\\[^\\]+/i, '~').replace(/^\/(?:Users|home)\/[^/]+(?=\/|$)/, '~')
}
