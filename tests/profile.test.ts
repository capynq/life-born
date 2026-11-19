import { describe, expect, test } from 'bun:test'
import { Profiler } from '../src/bench/profiler'
import { createGameRegion } from '../src/worker/simHost'

describe('Profiler', () => {
  test('accumulates ms and calls per label with a fake clock', () => {
    let now = 0
    const profiler = new Profiler(() => now)
    profiler.begin('a')
    now = 5
    profiler.end('a')
    profiler.begin('b')
    now = 7
    profiler.end('b')
    profiler.begin('a')
    now = 10
    profiler.end('a')
    expect(profiler.snapshot()).toEqual([
      { label: 'a', ms: 8, calls: 2 },
      { label: 'b', ms: 2, calls: 1 },
    ])
    profiler.reset()
    expect(profiler.snapshot()).toEqual([])
  })

  test('end records under the label passed to end, so the solver can refine gravity labels', () => {
    let now = 0
    const profiler = new Profiler(() => now)
    profiler.begin('gravity')
    now = 3
    profiler.end('gravity:tree')
    expect(profiler.snapshot()).toEqual([{ label: 'gravity:tree', ms: 3, calls: 1 }])
  })
})

function bangedRegion(seed: number, withProfiler: boolean): { region: ReturnType<typeof createGameRegion>; profiler: Profiler | null } {
  const region = createGameRegion(seed, { cosmos: false })
  const profiler = withProfiler ? new Profiler(() => performance.now()) : null
  region.profiler = profiler
  region.enqueue({ type: 'bang' })
  return { region, profiler }
}

describe('region profiling', () => {
  test('attaching a profiler does not change simulation positions', () => {
    const plain = bangedRegion(4, false).region
    const profiled = bangedRegion(4, true).region
    for (let s = 0; s < 300; s++) {
      plain.step()
      profiled.step()
    }
    expect(plain.bodies.count).toBe(profiled.bodies.count)
    expect(plain.bodies.count).toBeGreaterThan(0)
    for (let i = 0; i < plain.bodies.count; i++) {
      expect(profiled.bodies.x[i]).toBe(plain.bodies.x[i])
      expect(profiled.bodies.y[i]).toBe(plain.bodies.y[i])
    }
  })

  test('labels include gravity, integrate, commands and the scheduled system ids', () => {
    const { region, profiler } = bangedRegion(4, true)
    if (!profiler) {
      throw new Error('profiler expected')
    }
    for (let s = 0; s < 300; s++) {
      region.step()
    }
    const labels = profiler.snapshot().map((row) => row.label)
    expect(labels.some((label) => label.startsWith('gravity'))).toBe(true)
    expect(labels).toContain('integrate')
    expect(labels).toContain('commands')
    expect(labels).toContain('collisions.resolve')
    expect(labels).toContain('accretion.ignite')
    expect(labels).toContain('cooling.damp')
    expect(labels).toContain('starFormation.form')
    expect(labels).toContain('inflow.spawn')
  })
})
