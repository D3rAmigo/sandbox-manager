// Input validation for everything that ends up as an sbx argument.
// Arguments are always passed as an argv array (never through a shell), but we
// still refuse values that sbx could read as a flag or that cannot be valid.

import { existsSync, statSync } from 'node:fs'
import { isAbsolute } from 'node:path'
import { mt } from './i18n'

export class ValidationError extends Error {}

function fail(msg: string): never {
  throw new ValidationError(msg)
}

const PART = '[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?'
const NAME_RE = new RegExp(`^${PART}(?:\\.${PART})*$`)

/** Sandbox name: 2–63 letters, digits, hyphens or periods (see `sbx create --help`). */
export function sandboxName(v: unknown): string {
  if (typeof v !== 'string') fail(mt('v.nameMissing'))
  if (v.length < 2 || v.length > 63) fail(mt('v.nameLength'))
  if (!NAME_RE.test(v)) fail(mt('v.nameChars'))
  if (v.toLowerCase() === 'default') fail(mt('v.nameReserved'))
  return v
}

export function agentName(v: unknown, allowed: string[]): string {
  if (typeof v !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(v)) fail(mt('v.agentInvalid'))
  if (allowed.length && !allowed.includes(v)) fail(mt('v.agentUnknown', { agent: v }))
  return v
}

/** Windows needs a drive letter (C:\…); macOS and Linux an absolute path (/…). */
export function hostPathShape(p: string, platform: string = process.platform): 'ok' | 'unc' | 'relative' {
  // Network and device paths are refused before touching them: even checking whether
  // \\server\share exists makes Windows sign in to that server with the user's account.
  if (/^[\\/]{2}/.test(p)) return 'unc'
  const absolute = platform === 'win32' ? /^[A-Za-z]:[\\/]/.test(p) : p.startsWith('/') && !p.includes('\0')
  return absolute ? 'ok' : 'relative'
}

function existingDir(p: string): string {
  const shape = hostPathShape(p)
  if (shape === 'unc') fail(mt('v.noUnc', { path: p }))
  if (shape !== 'ok' || !isAbsolute(p) || p.startsWith('-')) fail(mt('v.notAbsolute', { path: p }))
  if (!existsSync(p) || !statSync(p).isDirectory()) fail(mt('v.noDir', { path: p }))
  return p
}

export function workspace(v: unknown): string {
  if (typeof v !== 'string' || !v.trim()) fail(mt('v.workspaceMissing'))
  return existingDir(v.trim())
}

/** Extra workspace: PATH[:TARGET][:ro] with a host path (C:\… on Windows, /… elsewhere). */
export function extraWorkspace(v: unknown): string {
  if (typeof v !== 'string' || !v.trim()) fail(mt('v.workspaceEmpty'))
  let s = v.trim()
  let suffix = ''
  if (s.toLowerCase().endsWith(':ro')) {
    suffix = ':ro'
    s = s.slice(0, -3)
  }
  let target = ''
  const idx = s.lastIndexOf(':/')
  // On Windows the drive letter's colon (C:/) is not a target separator.
  if (idx > (process.platform === 'win32' ? 2 : 0)) {
    target = s.slice(idx + 1)
    s = s.slice(0, idx)
    if (!/^\/[^:]*$/.test(target)) fail(mt('v.badTarget', { target }))
  }
  existingDir(s)
  return s + (target ? `:${target}` : '') + suffix
}

export function cpus(v: unknown): number | undefined {
  if (v === undefined || v === null || v === '') return undefined
  const n = Number(v)
  if (!Number.isInteger(n) || n < 0 || n > 256) fail(mt('v.cpus'))
  return n
}

export function memory(v: unknown): string | undefined {
  if (v === undefined || v === null || v === '') return undefined
  if (typeof v !== 'string' || !/^\d+(\.\d+)?[kKmMgGtT]?$/.test(v.trim())) fail(mt('v.memory'))
  return v.trim()
}

const PORT_RE = /^(?:(?:\d{1,3}(?:\.\d{1,3}){3}|\[[0-9a-fA-F:]+\]):)?(?:\d{1,5}:)?\d{1,5}(?:\/(?:tcp|udp)[46]?)?$/

/** Port spec: [[HOST_IP:]HOST_PORT:]SANDBOX_PORT[/PROTOCOL] */
export function portSpec(v: unknown): string {
  if (typeof v !== 'string' || !PORT_RE.test(v.trim())) fail(mt('v.port', { value: String(v) }))
  return v.trim()
}

export function template(v: unknown): string | undefined {
  if (v === undefined || v === null || v === '') return undefined
  if (typeof v !== 'string' || v.startsWith('-') || !/^[A-Za-z0-9][A-Za-z0-9._\-/:@]*$/.test(v.trim())) fail(mt('v.template'))
  return v.trim()
}

/** Comma-separated network resources for `sbx policy allow|deny network`. */
export function resources(v: unknown): string {
  if (typeof v !== 'string') fail(mt('v.resourceMissing'))
  const parts = v
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
  if (!parts.length) fail(mt('v.resourceMissing'))
  for (const p of parts) {
    if (p.startsWith('-') || !/^[A-Za-z0-9*?[\]!._:\-/]+$/.test(p)) fail(mt('v.resourceInvalid', { value: p }))
  }
  return parts.join(',')
}

export function decision(v: unknown): 'allow' | 'deny' {
  if (v !== 'allow' && v !== 'deny') fail(mt('v.decision'))
  return v
}

/** IDs of rules, approvals and approval options. */
export function id(v: unknown): string {
  if (typeof v !== 'string' || v.startsWith('-') || !/^[A-Za-z0-9._:-]{1,200}$/.test(v)) fail(mt('v.id', { value: String(v) }))
  return v
}

/** A service name that `sbx secret set` lists. */
export function secretService(v: unknown, allowed: string[]): string {
  if (typeof v !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(v)) fail(mt('v.serviceInvalid'))
  if (allowed.length && !allowed.includes(v)) fail(mt('v.serviceUnknown', { service: v }))
  return v
}

/** An API key or token: one line, sent to sbx on stdin. */
export function secretValue(v: unknown): string {
  if (typeof v !== 'string' || !v.trim()) fail(mt('v.secretMissing'))
  const s = v.trim()
  if (s.length > 16384 || /[\0\r\n]/.test(s)) fail(mt('v.secretInvalid'))
  return s
}

/**
 * Agent arguments typed by the user, split like a shell would: whitespace separates,
 * "double" or 'single' quotes group. No escapes, so Windows paths stay as typed.
 * They follow `--`, so sbx itself never reads them as its own flags.
 */
export function agentArgs(v: unknown): string[] {
  if (typeof v !== 'string' || v.length > 2000 || /[\0\r\n]/.test(v)) fail(mt('v.argsInvalid'))
  const out: string[] = []
  let cur = ''
  let started = false
  let quote: string | null = null
  for (const ch of v) {
    if (quote) {
      if (ch === quote) quote = null
      else cur += ch
    } else if (ch === '"' || ch === "'") {
      quote = ch
      started = true
    } else if (/\s/.test(ch)) {
      if (started) out.push(cur)
      cur = ''
      started = false
    } else {
      cur += ch
      started = true
    }
  }
  if (quote) fail(mt('v.argsQuote'))
  if (started) out.push(cur)
  if (!out.length) fail(mt('v.argsMissing'))
  if (out.length > 64) fail(mt('v.argsInvalid'))
  return out
}

export function command(v: unknown): string {
  if (typeof v !== 'string' || !v.trim()) fail(mt('v.commandMissing'))
  if (v.length > 4000 || v.includes('\0')) fail(mt('v.commandInvalid'))
  return v
}
