// Windows: Docker Sandboxes runs its sandboxes in a small VM, which needs the Windows hypervisor
// (the "Windows Hypervisor Platform" feature) and virtualization switched on in the firmware.
// The check only reads (no admin rights needed); switching the feature on asks for them through UAC.

import { execFile } from 'node:child_process'
import type { HypervisorState } from '@shared/types'

/** Fixed PowerShell text, nothing user-typed. Prints one JSON line. */
const PROBE =
  '$c = Get-CimInstance Win32_ComputerSystem; $p = Get-CimInstance Win32_Processor | Select-Object -First 1; ' +
  '@{ hypervisor = [bool]$c.HypervisorPresent; firmware = [bool]$p.VirtualizationFirmwareEnabled } | ConvertTo-Json -Compress'

/**
 * ok: a hypervisor is running. bios: none is running and the firmware has virtualization off, so Windows
 * cannot fix it. off: none is running but the firmware allows it (feature or boot setting is off).
 * (While a hypervisor runs, Windows reports the firmware flag as false, so it only counts when none runs.)
 */
export function parseHypervisor(out: string): HypervisorState {
  try {
    const j = JSON.parse(out.trim().split(/\r?\n/).pop() ?? '') as { hypervisor?: unknown; firmware?: unknown }
    if (j.hypervisor === true) return 'ok'
    if (j.hypervisor === false) return j.firmware === false ? 'bios' : 'off'
  } catch {
    /* falls through */
  }
  return 'unknown'
}

export function hypervisorCheck(): Promise<HypervisorState> {
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PROBE], { windowsHide: true, timeout: 20_000 }, (err, stdout) =>
      resolve(err ? 'unknown' : parseHypervisor(String(stdout)))
    )
  })
}

/**
 * What runs elevated: the feature Docker documents for Windows, and the boot setting that lets the
 * hypervisor start (it may have been switched off for other software). Needs a restart afterwards.
 */
const ELEVATED = [
  'Enable-WindowsOptionalFeature -Online -FeatureName HypervisorPlatform -All -NoRestart',
  'bcdedit /set hypervisorlaunchtype auto',
  "Write-Host ''",
  "Read-Host 'Press Enter to close this window'"
].join('; ')

/** Arguments for powershell.exe in a terminal tab: UAC prompt, then the elevated window runs ELEVATED. */
export function enableHypervisorArgs(intro: string): string[] {
  const encoded = Buffer.from(ELEVATED, 'utf16le').toString('base64')
  const script = `Write-Host '${intro.replace(/'/g, "''")}'; Start-Process -FilePath powershell.exe -Verb RunAs -Wait -ArgumentList '-NoProfile','-EncodedCommand','${encoded}'`
  return ['-NoProfile', '-NoLogo', '-Command', script]
}

export const ELEVATED_SCRIPT = ELEVATED
