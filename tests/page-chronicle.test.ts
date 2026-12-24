import { describe, expect, test } from 'bun:test'
import { GalaxyChronicle, type ChronicleRow } from '../src/galaxies/chronicle'
import { HOLE_STATE } from '../src/features/smbh'
import type { PageState } from '../src/save/format'

const RUN_S = 16

function row(uid: number, over: Partial<ChronicleRow> = {}): ChronicleRow {
  return { uid, name: `G${uid}`, stars: 50, born: 0, mass: 1000, type: 'IRREGULAR', hole: -1, holeState: HOLE_STATE.none, ...over }
}

function roundTrip<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

describe('chronicle in the page state', () => {
  test('the chronicle round-trips through json with its samples and timeline', () => {
    const chronicle = new GalaxyChronicle()
    for (let i = 0; i < 20; i++) {
      chronicle.observe(i * RUN_S, [row(1, { stars: 50 + i, type: i < 10 ? 'IRREGULAR' : 'DISC' })])
    }
    const page: Pick<PageState, 'chronicle'> = { chronicle: roundTrip(chronicle.toJSON()) }
    const restored = GalaxyChronicle.fromJSON(page.chronicle)
    expect(restored.view(1)).toEqual(chronicle.view(1))
    expect(restored.size).toBe(chronicle.size)
    const next = [row(1, { stars: 80, type: 'DISC' })]
    expect(restored.observe(20 * RUN_S, next)).toEqual(chronicle.observe(20 * RUN_S, next))
    expect(restored.view(1)).toEqual(chronicle.view(1))
  })
})
