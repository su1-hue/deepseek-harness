import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { appendEvent, readEvents, readPending, removePending, writePending } from '../src/log.ts'
import type { ShareRequest } from '../src/policy.ts'

let home: string
const logFile = (): string => join(home, 'shares.jsonl')
const pendingFile = (): string => join(home, 'pending.json')

function sampleRequest(id: string): ShareRequest {
  return {
    requestId: id,
    source: 'session-share',
    target: { type: 'session', id: `sess-${id}`, title: 'Sync' },
    recipient: { sub: 'user-a' },
    permission: 'view',
    requestedAt: '2026-11-30T00:00:00Z',
  }
}

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'agentia-'))
})

afterEach(async () => {
  await rm(home, { recursive: true, force: true })
})

describe('appendEvent', () => {
  it('creates the home, stamps the clock, and appends one JSON line', async () => {
    const event = await appendEvent(logFile(), { event: 'share-requested', requestId: 'req-1' }, () => 'TS')
    expect(event).toEqual({ ts: 'TS', event: 'share-requested', requestId: 'req-1' })
    const raw = await readFile(logFile(), 'utf8')
    expect(raw).toBe(`${JSON.stringify(event)}\n`)
  })

  it('accumulates lines in order', async () => {
    await appendEvent(logFile(), { event: 'share-requested', requestId: 'a' }, () => 'T1')
    await appendEvent(logFile(), { event: 'share-decided', requestId: 'a' }, () => 'T2')
    const events = await readEvents(logFile())
    expect(events.map(e => e.ts)).toEqual(['T1', 'T2'])
  })
})

describe('readEvents', () => {
  it('returns empty when the log does not exist', async () => {
    expect(await readEvents(logFile())).toEqual([])
  })

  it('skips corrupt and empty lines', async () => {
    await writeFile(logFile(), '{"ts":"T1","event":"share-requested"}\nnot json\n\n{"ts":"T2","event":"share-decided"}\n{"ts":"T3"}\n')
    const events = await readEvents(logFile())
    expect(events.map(e => e.ts)).toEqual(['T1', 'T2'])
  })

  it('keeps only the last events when a limit is given', async () => {
    for (let i = 0; i < 5; i += 1) {
      await appendEvent(logFile(), { event: 'share-requested', requestId: `r${i}` }, () => `T${i}`)
    }
    const events = await readEvents(logFile(), 2)
    expect(events.map(e => e.requestId)).toEqual(['r3', 'r4'])
  })

  it('returns everything without a limit', async () => {
    for (let i = 0; i < 3; i += 1) {
      await appendEvent(logFile(), { event: 'share-requested', requestId: `r${i}` }, () => `T${i}`)
    }
    expect((await readEvents(logFile())).length).toBe(3)
  })
})

describe('readPending', () => {
  it('returns empty when the queue does not exist', async () => {
    expect(await readPending(pendingFile())).toEqual([])
  })

  it('returns empty for an empty file', async () => {
    await writeFile(pendingFile(), '')
    expect(await readPending(pendingFile())).toEqual([])
  })

  it('returns empty when the file is not an array', async () => {
    await writeFile(pendingFile(), '{"requestId":"req-1"}')
    expect(await readPending(pendingFile())).toEqual([])
  })

  it('round-trips a queue', async () => {
    const requests = [sampleRequest('a'), sampleRequest('b')]
    await writePending(pendingFile(), requests)
    expect(await readPending(pendingFile())).toEqual(requests)
  })
})

describe('removePending', () => {
  it('removes the matching request and persists the remainder', async () => {
    await writePending(pendingFile(), [sampleRequest('a'), sampleRequest('b'), sampleRequest('c')])
    const remaining = await removePending(pendingFile(), 'b')
    expect(remaining.map(r => r.requestId)).toEqual(['a', 'c'])
    expect((await readPending(pendingFile())).map(r => r.requestId)).toEqual(['a', 'c'])
  })

  it('leaves the queue unchanged for an unknown id', async () => {
    await writePending(pendingFile(), [sampleRequest('a')])
    const remaining = await removePending(pendingFile(), 'zzz')
    expect(remaining.map(r => r.requestId)).toEqual(['a'])
  })

  it('is safe on a missing queue', async () => {
    expect(await removePending(pendingFile(), 'zzz')).toEqual([])
  })
})
