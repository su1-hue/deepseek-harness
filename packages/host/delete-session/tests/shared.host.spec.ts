/** The shared `parseDeleteOutcome` helper: every branch of the discriminated outcome. */

import { describe, expect, it } from 'vitest'
import { parseDeleteOutcome } from '../src/shared.ts'

describe('parseDeleteOutcome', () => {
  it('returns undefined for a non-object body', () => {
    expect(parseDeleteOutcome('a string')).toBeUndefined()
    expect(parseDeleteOutcome(42)).toBeUndefined()
    expect(parseDeleteOutcome(undefined)).toBeUndefined()
  })

  it('returns undefined for a null body', () => {
    expect(parseDeleteOutcome(null)).toBeUndefined()
  })

  it('returns the success outcome for a deleted body', () => {
    expect(parseDeleteOutcome({ deleted: true })).toEqual({ deleted: true })
  })

  it('returns undefined when the code is missing or not a string', () => {
    expect(parseDeleteOutcome({})).toBeUndefined()
    expect(parseDeleteOutcome({ code: 123 })).toBeUndefined()
    expect(parseDeleteOutcome({ deleted: false })).toBeUndefined()
  })

  it('returns undefined for an unrecognized code', () => {
    expect(parseDeleteOutcome({ code: 'weird' })).toBeUndefined()
  })

  it('parses a full session-active refusal, filtering and mapping the activity', () => {
    const outcome = parseDeleteOutcome({
      code: 'session-active',
      message: 'the session is running',
      sessionId: 'session-01234567-89ab-4cde-8f01-23456789abcd',
      activity: [
        { kind: 'turn' },
        'not-an-object',
        null,
        { id: 1 },
        { kind: 'subagent', names: [1, 'Explore'] },
      ],
    })
    expect(outcome).toEqual({
      code: 'session-active',
      message: 'the session is running',
      sessionId: 'session-01234567-89ab-4cde-8f01-23456789abcd',
      activity: [{ kind: 'turn' }, { kind: 'subagent', names: ['1', 'Explore'] }],
    })
  })

  it('fills empty strings for a bare session-active refusal with no activity', () => {
    expect(parseDeleteOutcome({ code: 'session-active' })).toEqual({
      code: 'session-active',
      message: '',
      sessionId: '',
      activity: [],
    })
  })

  it('parses a session-id-invalid refusal', () => {
    expect(parseDeleteOutcome({ code: 'session-id-invalid', message: 'bad id', sessionId: 's' })).toEqual({
      code: 'session-id-invalid',
      message: 'bad id',
      sessionId: 's',
    })
    expect(parseDeleteOutcome({ code: 'session-id-invalid' })).toEqual({
      code: 'session-id-invalid',
      message: '',
      sessionId: '',
    })
  })

  it('parses a not-found refusal', () => {
    expect(parseDeleteOutcome({ code: 'not-found', message: 'gone', sessionId: 's' })).toEqual({
      code: 'not-found',
      message: 'gone',
      sessionId: 's',
    })
    expect(parseDeleteOutcome({ code: 'not-found' })).toEqual({
      code: 'not-found',
      message: '',
      sessionId: '',
    })
  })
})
