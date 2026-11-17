import { describe, expect, test } from 'bun:test'
import { Bodies, Kind } from '../src/sim/bodies'

function slotCapacity(bodies: Bodies): number {
  return (bodies as unknown as { slotKeys: Uint32Array }).slotKeys.length
}

function expectLookupsCorrect(bodies: Bodies): void {
  for (let i = 0; i < bodies.count; i++) {
    expect(bodies.indexOf(bodies.id[i])).toBe(i)
  }
}

function churn(bodies: Bodies, cycles: number, liveTarget: number, seedOffset: number, onCycle: (cycle: number) => void): number {
  let peak = bodies.count
  for (let c = 0; c < cycles; c++) {
    bodies.add({ kind: Kind.Dust, x: c, y: 0, mass: 1 })
    if (bodies.count > liveTarget) {
      const index = Math.floor(((c + seedOffset) * 2654435761) % bodies.count)
      bodies.remove(index)
    }
    peak = Math.max(peak, bodies.count)
    onCycle(c)
  }
  return peak
}

describe('Bodies id lookup', () => {
  test('100k add/remove cycles with increasing ids keep capacity bounded and lookups correct', () => {
    const bodies = new Bodies(16)
    const liveTarget = 1000
    const peak = churn(bodies, 100_000, liveTarget, 0, (c) => {
      if (c % 997 === 0) {
        expectLookupsCorrect(bodies)
      }
    })
    expect(bodies.exportState().nextId - 1).toBe(100_000)
    expect(slotCapacity(bodies)).toBeLessThanOrEqual(4 * peak)
    expectLookupsCorrect(bodies)
    expect(bodies.indexOf(0)).toBe(-1)
    expect(bodies.indexOf(999_999_999)).toBe(-1)
  })

  test('removed ids report -1 and lookups stay correct after a snapshot restore', () => {
    const bodies = new Bodies(16)
    const removedIds: number[] = []
    churn(bodies, 20_000, 500, 7, () => {})
    for (let i = 0; i < 200; i++) {
      const index = (i * 37) % bodies.count
      removedIds.push(bodies.id[index])
      bodies.remove(index)
    }
    for (const id of removedIds) {
      expect(bodies.indexOf(id)).toBe(-1)
    }
    expectLookupsCorrect(bodies)

    const restored = new Bodies(4)
    restored.importState(bodies.exportState())
    expect(restored.count).toBe(bodies.count)
    expectLookupsCorrect(restored)
    for (const id of removedIds) {
      expect(restored.indexOf(id)).toBe(-1)
    }

    const peak = churn(restored, 100_000, 500, 3, (c) => {
      if (c % 991 === 0) {
        expectLookupsCorrect(restored)
      }
    })
    expect(slotCapacity(restored)).toBeLessThanOrEqual(4 * Math.max(peak, 500))
    expectLookupsCorrect(restored)
  })
})
