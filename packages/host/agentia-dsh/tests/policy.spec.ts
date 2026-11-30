import { describe, expect, it } from 'vitest'
import { defaultPolicy, evaluatePolicy, piiMatcher, type Policy, type ShareRequest } from '../src/policy.ts'

function request(overrides: Partial<ShareRequest> = {}): ShareRequest {
  return {
    requestId: 'req-1',
    source: 'session-share',
    target: { type: 'session', id: 'sess-1', title: 'Weekly sync' },
    recipient: { sub: 'user-a', email: 'a@example.com' },
    permission: 'view',
    requestedAt: '2026-11-30T00:00:00Z',
    ...overrides,
  }
}

function policy(overrides: Partial<Policy> = {}): Policy {
  return { ...defaultPolicy(), ...overrides }
}

describe('defaultPolicy', () => {
  it('requires consent, logs, caps at view, and ships the standard PII patterns', () => {
    const p = defaultPolicy()
    expect(p.requireConsent).toBe(true)
    expect(p.logAll).toBe(true)
    expect(p.maxPermission).toBe('view')
    expect(p.allowedRecipients).toBeNull()
    expect(p.deniedRecipients).toEqual([])
    expect(p.piiPatterns).toEqual([
      '\\b[\\w.+-]+@[\\w-]+\\.[a-z]{2,}\\b',
      'sk_test_',
      '6LdpuLQp',
    ])
  })

  it('returns a fresh object on every call', () => {
    const a = defaultPolicy()
    a.deniedRecipients.push('x')
    expect(defaultPolicy().deniedRecipients).toEqual([])
  })
})

describe('piiMatcher', () => {
  it('compiles regular expressions case-insensitively', () => {
    const match = piiMatcher('\\b[\\w.+-]+@[\\w-]+\\.[a-z]{2,}\\b')
    expect(match('contact su1@vr2.in')).toBe(true)
    expect(match('plain text')).toBe(false)
  })

  it('falls back to a literal substring match for invalid patterns', () => {
    const match = piiMatcher('a(b')
    expect(match('has a(b inside')).toBe(true)
    expect(match('no marker here')).toBe(false)
  })
})

describe('evaluatePolicy', () => {
  it('denies a recipient on the deny list', () => {
    const d = evaluatePolicy(request({ recipient: { sub: 'bad' } }), policy({ deniedRecipients: ['bad'] }))
    expect(d.status).toBe('deny')
    expect(d.reasons).toEqual(['recipient-denied'])
  })

  it('denies a recipient outside an allow list', () => {
    const d = evaluatePolicy(request({ recipient: { sub: 'other' } }), policy({ allowedRecipients: ['user-a'] }))
    expect(d.status).toBe('deny')
    expect(d.reasons).toEqual(['recipient-not-allowed'])
  })

  it('allows a recipient on the allow list, subject to consent', () => {
    const d = evaluatePolicy(request(), policy({ allowedRecipients: ['user-a'] }))
    expect(d.status).toBe('pending')
    expect(d.reasons).toEqual(['consent-required'])
  })

  it('denies a permission above the policy maximum', () => {
    const d = evaluatePolicy(request({ permission: 'edit' }), policy({ maxPermission: 'view' }))
    expect(d.status).toBe('deny')
    expect(d.reasons).toEqual(['permission-exceeds-max'])
  })

  it('collects several deny reasons at once', () => {
    const d = evaluatePolicy(
      request({ permission: 'edit', recipient: { sub: 'bad' } }),
      policy({ maxPermission: 'view', deniedRecipients: ['bad'], allowedRecipients: ['user-a'] }),
    )
    expect(d.status).toBe('deny')
    expect(d.reasons).toEqual(['recipient-denied', 'recipient-not-allowed', 'permission-exceeds-max'])
  })

  it('flags PII in the title and forces a human decision even without consent', () => {
    const d = evaluatePolicy(
      request({ target: { type: 'session', id: 'sess-1', title: 'contact su1@vr2.in' } }),
      policy({ requireConsent: false }),
    )
    expect(d.status).toBe('pending')
    expect(d.reasons).toEqual(['pii-detected'])
  })

  it('flags PII in the payload summary', () => {
    const d = evaluatePolicy(
      request({ payloadSummary: 'stripe key sk_test_51OMRNG here' }),
      policy({ requireConsent: false }),
    )
    expect(d.status).toBe('pending')
    expect(d.reasons).toEqual(['pii-detected'])
  })

  it('requires consent for clean requests when requireConsent is on', () => {
    const d = evaluatePolicy(request(), policy({ requireConsent: true }))
    expect(d.status).toBe('pending')
    expect(d.reasons).toEqual(['consent-required'])
  })

  it('allows clean requests when consent is not required', () => {
    const d = evaluatePolicy(request(), policy({ requireConsent: false }))
    expect(d.status).toBe('allow')
    expect(d.reasons).toEqual([])
  })

  it('ignores empty surfaces instead of matching everything', () => {
    const d = evaluatePolicy(
      request({ target: { type: 'session', id: 'sess-1' } }),
      policy({ requireConsent: false, piiPatterns: ['.*'] }),
    )
    expect(d.status).toBe('allow')
  })

  it('uses the literal fallback for invalid patterns in the request path', () => {
    const d = evaluatePolicy(
      request({ target: { type: 'session', id: 'sess-1', title: 'the a(b marker' } }),
      policy({ requireConsent: false, piiPatterns: ['a(b'] }),
    )
    expect(d.status).toBe('pending')
    expect(d.reasons).toEqual(['pii-detected'])
  })
})
