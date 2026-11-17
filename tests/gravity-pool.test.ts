import { describe, expect, test } from 'bun:test'
import { AutoGravity } from '../src/sim/autoGravity'
import { Bodies, Kind } from '../src/sim/bodies'
import { partitionLeaves } from '../src/sim/partition'
import { Rng } from '../src/sim/rng'

const G = 50
const SOFTENING = 2

function partition(weights: number[], parts: number): number[] {
  const count = weights.length
  const leafNodes = Int32Array.from(weights.map((_, i) => i))
  const nodeStart = new Int32Array(count)
  const nodeEnd = new Int32Array(count)
  let at = 0
  weights.forEach((w, i) => {
    nodeStart[i] = at
    at += w
    nodeEnd[i] = at
  })
  return Array.from(partitionLeaves(leafNodes, nodeStart, nodeEnd, count, parts, new Int32Array(parts + 1)))
}

describe('partitionLeaves', () => {
  test('covers every leaf exactly once in contiguous, ordered chunks', () => {
    const weights = [3, 24, 7, 1, 19, 22, 5, 9, 16, 2]
    for (const parts of [1, 2, 3, 4]) {
      const bounds = partition(weights, parts)
      expect(bounds[0]).toBe(0)
      expect(bounds[parts]).toBe(weights.length)
      for (let j = 0; j < parts; j++) {
        expect(bounds[j + 1]).toBeGreaterThanOrEqual(bounds[j])
      }
    }
  })

  test('balances total body count across chunks to within one leaf', () => {
    const weights = Array.from({ length: 64 }, (_, i) => 1 + (i * 7) % 24)
    const total = weights.reduce((a, b) => a + b, 0)
    const largest = Math.max(...weights)
    for (const parts of [2, 3, 4]) {
      const bounds = partition(weights, parts)
      for (let j = 0; j < parts; j++) {
        let sum = 0
        for (let l = bounds[j]; l < bounds[j + 1]; l++) {
          sum += weights[l]
        }
        expect(Math.abs(sum - total / parts)).toBeLessThanOrEqual(largest)
      }
    }
  })

  test('handles an empty tree', () => {
    expect(partition([], 3)).toEqual([0, 0, 0, 0])
  })
})

async function untilReady(solver: AutoGravity): Promise<void> {
  const limit = performance.now() + 10000
  while (!solver.poolReady) {
    if (performance.now() > limit) {
      throw new Error('gravity helpers did not start')
    }
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

function scene(seed: number, massive: number, probes: number): Bodies {
  const rng = new Rng(seed)
  const bodies = new Bodies(massive + probes)
  const centres = Array.from({ length: 6 }, () => ({ x: rng.range(-300, 300), y: rng.range(-300, 300) }))
  for (let i = 0; i < massive; i++) {
    const clumped = i < Math.floor(massive * 0.6)
    const c = centres[i % centres.length]
    const x = clumped ? c.x + 20 * rng.gaussian() : rng.range(-300, 300)
    const y = clumped ? c.y + 20 * rng.gaussian() : rng.range(-300, 300)
    bodies.add({ kind: Kind.Dust, x, y, mass: rng.range(0.5, 2) })
  }
  for (let p = 0; p < probes; p++) {
    bodies.add({ kind: Kind.Probe, x: rng.range(-400, 400), y: rng.range(-400, 400), mass: 0 })
  }
  return bodies
}

function nudge(bodies: Bodies, seed: number): void {
  const rng = new Rng(seed)
  for (let i = 0; i < bodies.count; i++) {
    bodies.x[i] += rng.range(-1, 1)
    bodies.y[i] += rng.range(-1, 1)
  }
}

describe('threaded tree gravity', () => {
  test('matches single-thread bit for bit over several steps, and the pool actually ran', async () => {
    const serial = new AutoGravity(450, 1.3, { threads: 0 })
    const threaded = new AutoGravity(450, 1.3, { threads: 3, parallelMinMassive: 0 })
    try {
      expect(threaded.helperCount).toBeGreaterThan(0)
      await untilReady(threaded)
      const a = scene(7, 900, 40)
      const b = scene(7, 900, 40)
      for (let step = 0; step < 4; step++) {
        serial.compute(a, G, SOFTENING)
        threaded.compute(b, G, SOFTENING)
        expect(b.count).toBe(a.count)
        for (let i = 0; i < a.count; i++) {
          expect(Object.is(b.ax[i], a.ax[i])).toBe(true)
          expect(Object.is(b.ay[i], a.ay[i])).toBe(true)
        }
        nudge(a, 100 + step)
        nudge(b, 100 + step)
      }
      expect(threaded.pooledEvaluations).toBe(4)
      expect(serial.lastMode).toBe('tree')
    } finally {
      serial.dispose()
      threaded.dispose()
    }
  })

  test('leaves interaction counts identical to single-thread', async () => {
    const serial = new AutoGravity(450, 1.3, { threads: 0 })
    const threaded = new AutoGravity(450, 1.3, { threads: 2, parallelMinMassive: 0 })
    try {
      await untilReady(threaded)
      const a = scene(11, 700, 0)
      const b = scene(11, 700, 0)
      serial.compute(a, G, SOFTENING)
      threaded.compute(b, G, SOFTENING)
      const counts = (solver: AutoGravity): number => (solver as unknown as { tree: { lastInteractions: number } }).tree.lastInteractions
      expect(counts(threaded)).toBe(counts(serial))
    } finally {
      serial.dispose()
      threaded.dispose()
    }
  })
})
