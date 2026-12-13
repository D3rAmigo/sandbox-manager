import { describe, expect, it } from 'vitest'
import { checkState } from '../src/shared/setup'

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
