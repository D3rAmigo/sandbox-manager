import { describe, expect, it } from 'vitest'
import { checkState, isUpdateCheckFailure, setupIsSettled } from '../src/shared/setup'
import type { SetupCheck, SetupState } from '../src/shared/types'

const chk = (status: string) => ({ id: 'authentication', name: 'Authentication', status, message: '' })

describe('checkState', () => {
  it('treats pass as ok', () => expect(checkState(chk('pass'))).toBe('ok'))
  it('does not treat a skipped check (daemon down) as signed in', () => expect(checkState(chk('skip'))).toBe('unverified'))
  it('treats fail and warn as bad', () => {
    expect(checkState(chk('fail'))).toBe('bad')
    expect(checkState(chk('warn'))).toBe('bad')
  })
  it('keeps a missing check ok for older sbx versions', () => expect(checkState(undefined)).toBe('ok'))
})

const bv = (status: string, message: string): SetupCheck => ({
  id: 'binary-version',
  name: 'Binary version',
  status,
  message,
  detail: 'unexpected status code: 403'
})
const state = (checks: SetupCheck[], extra: Partial<SetupState> = {}): SetupState => ({ sbxFound: true, sbxPath: 'sbx', installer: null, checks, ...extra })
const pass = (id: string): SetupCheck => ({ id, name: id, status: 'pass', message: 'ok' })

describe('failed update check (GitHub 403)', () => {
  it('is recognised only for the version check that could not ask GitHub', () => {
    expect(isUpdateCheckFailure(bv('warn', 'could not check for updates'))).toBe(true)
    expect(isUpdateCheckFailure(bv('warn', 'update available: v0.57.0'))).toBe(false)
    expect(isUpdateCheckFailure({ ...bv('warn', 'could not check for updates'), id: 'daemon' })).toBe(false)
    expect(isUpdateCheckFailure(bv('fail', 'could not check for updates'))).toBe(false)
  })
  it('does not stop the setup from counting as settled', () => {
    const s = state([pass('authentication'), pass('global-network-policy'), bv('warn', 'could not check for updates')])
    expect(setupIsSettled(s)).toBe(true)
  })
  it('stays unsettled for a real problem, an unverified sign-in, a missing sbx or a hypervisor problem', () => {
    expect(setupIsSettled(state([pass('authentication'), { id: 'virtualization', name: 'v', status: 'fail', message: 'no' }]))).toBe(false)
    expect(setupIsSettled(state([{ id: 'authentication', name: 'a', status: 'skip', message: 'skipped' }]))).toBe(false)
    expect(setupIsSettled({ ...state([]), sbxFound: false })).toBe(false)
    expect(setupIsSettled(state([pass('authentication')], { hypervisor: 'off' }))).toBe(false)
    expect(setupIsSettled(null)).toBe(false)
  })
})
