import type { PortMapping } from './types'

/** noVNC's port inside a desktop sandbox. */
export const DESKTOP_PORT = 6080

/** The host port of a sandbox's noVNC, if it is published on this computer only. */
export function desktopPort(ports: PortMapping[] | undefined): number | null {
  for (const p of ports ?? []) {
    if (p.sandbox_port !== DESKTOP_PORT || p.inactive) continue
    const host = p.host_ip ?? ''
    if (host !== '127.0.0.1' && host !== 'localhost') continue
    const port = p.host_port
    if (typeof port === 'number' && Number.isInteger(port) && port > 0 && port < 65536) return port
  }
  return null
}
