import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import type { SimEvent } from '../../src/engine/events'
import { SimClient } from '../../src/worker/client'
import type { FeedRecord } from '../../src/worker/feed'
import type { FromWorker } from '../../src/worker/protocol'
import { SimHost } from '../../src/worker/simHost'
import { SwarmTablesStore } from '../../src/worker/swarmTables'
import { WorldTablesStore } from '../../src/worker/worldTables'

const spies: { mockRestore(): void }[] = []

afterEach(() => {
  spies.splice(0).forEach((spy) => spy.mockRestore())
})

/* A page whose tab is hidden: frames arrive and nothing drains them. */
function hidden(frames: number, events: (frame: number) => SimEvent[]): SimClient {
  spies.push(spyOn(WorldTablesStore.prototype, 'take').mockImplementation(() => undefined), spyOn(SwarmTablesStore.prototype, 'take').mockImplementation(() => undefined))
  let deliver: (message: FromWorker) => void = () => undefined
  const client = new SimClient(1, (onMessage) => {
    deliver = onMessage
    return { send: () => undefined, dispose: () => undefined }
  })
  const { frame } = new SimHost({ seed: 1, threads: 0 }).snapshot(0)
  for (let i = 0; i < frames; i++) {
    const record = { type: 'starBorn', subjectId: i } as unknown as FeedRecord
    deliver({ type: 'frame', frame: { ...frame, events: [record] }, events: events(i), stats: { stepMs: 0, stepsThisTick: 0 } } as FromWorker)
  }
  return client
}

const drained = <T>(drain: () => T[]): { all: T[]; largest: number } => {
  const all: T[] = []
  let largest = 0
  for (let batch = drain(); batch.length > 0; batch = drain()) {
    largest = Math.max(largest, batch.length)
    all.push(...batch)
  }
  return { all, largest }
}

const born = (id: number): SimEvent => ({ type: 'starBorn', id }) as unknown as SimEvent
const hit = { type: 'planetImpact' } as unknown as SimEvent

describe('what waits for the next frame of a hidden tab', () => {
  test('a long backlog is handed over in bounded batches, in order, with nothing lost', () => {
    const client = hidden(5000, (i) => [born(i)])
    const events = drained(() => client.drainEvents())
    expect(events.largest).toBeLessThanOrEqual(1000)
    expect(events.all.map((e) => (e as unknown as { id: number }).id)).toEqual(Array.from({ length: 5000 }, (_, i) => i))
    const records = drained(() => client.drainFeed())
    expect(records.largest).toBeLessThanOrEqual(1000)
    expect(records.all.map((r) => r.subjectId)).toEqual(Array.from({ length: 5000 }, (_, i) => i))
  })

  test('events the page never reads are not kept', () => {
    const client = hidden(100, (i) => [hit, hit, born(i), hit])
    expect(drained(() => client.drainEvents()).all.map((e) => e.type)).toEqual(Array(100).fill('starBorn'))
  })
})
