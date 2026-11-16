import { describe, expect, test } from 'bun:test'
import { INFLOW, STAR_FORMATION } from '../src/config'
import { Region } from '../src/engine/region'
import { bangEpoch } from '../src/features/bang'
import { starFormationFeature } from '../src/features/starFormation'
import type { InflowParcel } from '../src/features/inflow'
import { Bodies, Kind } from '../src/sim/bodies'
import { Rng } from '../src/sim/rng'
import { createGameRegion } from '../src/worker/simHost'

const LONG_RUN_TIMEOUT_MS = 600000

function withKnobs(target: object, values: Record<string, unknown>, body: () => void): void {
  const record = target as Record<string, unknown>
  const saved: Record<string, unknown> = {}
  for (const key of Object.keys(values)) {
    saved[key] = record[key]
  }
  Object.assign(target, values)
  try {
    body()
  } finally {
    Object.assign(target, saved)
  }
}

function discPoint(rng: Rng, radius: number): [number, number] {
  let x = 0
  let y = 0
  do {
    x = rng.range(-radius, radius)
    y = rng.range(-radius, radius)
  } while (x * x + y * y > radius * radius)
  return [x, y]
}

function countKind(bodies: Bodies, kind: number): number {
  let n = 0
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === kind) {
      n++
    }
  }
  return n
}

function coldGasBlob(seed: number, darkClump: boolean): Region {
  const region = new Region(seed, { G: 0, dt: 1 / 30, softening: 4 }).install(starFormationFeature)
  const rng = new Rng(seed)
  for (let k = 0; k < 40; k++) {
    const [x, y] = discPoint(rng, 12)
    const id = region.addBody({ kind: Kind.Dust, x, y, vx: 0, vy: 0, mass: 2.5 })
    region.bodies.age[region.bodies.indexOf(id)] = 5
  }
  if (darkClump) {
    for (let k = 0; k < 40; k++) {
      const [x, y] = discPoint(rng, 12)
      region.addBody({ kind: Kind.DarkMatter, x, y, vx: 0, vy: 0, mass: 15 })
    }
  }
  return region
}

describe('dark-matter gated star formation', () => {
  test('a cold dense gas blob with no dark matter nearby forms no stars, the same blob inside a dark clump forms stars', () => {
    withKnobs(STAR_FORMATION, { minDarkMass: 60 }, () => {
      const bare = coldGasBlob(21, false)
      for (let s = 0; s < 300; s++) {
        bare.step()
      }
      expect(countKind(bare.bodies, Kind.Star)).toBe(0)

      const clumped = coldGasBlob(21, true)
      for (let s = 0; s < 300; s++) {
        clumped.step()
      }
      expect(countKind(clumped.bodies, Kind.Star)).toBeGreaterThanOrEqual(1)
    })
  })
})

describe('halo-seeded cosmic inflow', () => {
  test('every parcel spawned around a target halo starts within haloDistance times its r90, within 5 percent', () => {
    withKnobs(INFLOW, { mode: 'halos' }, () => {
      const region = createGameRegion(3)
      const parcels: InflowParcel[] = []
      region.events.on('inflowSpawn', (event) => {
        parcels.push(...event.parcels)
      })
      region.enqueue({ type: 'bang' })
      for (let s = 0; s < 900; s++) {
        region.step()
      }
      expect(bangEpoch(region)).toBe('cosmos')
      expect(parcels.length).toBeGreaterThan(0)
      for (const p of parcels) {
        const target = INFLOW.haloDistance * p.r90
        const distance = Math.hypot(p.x - p.cx, p.y - p.cy)
        expect(p.r90).toBeGreaterThan(0)
        expect(Math.abs(distance - target)).toBeLessThanOrEqual(0.05 * target + 1e-9)
      }
    })
  }, LONG_RUN_TIMEOUT_MS)
})

describe('determinism of the cosmic game region', () => {
  test('two createGameRegion(8) runs after bang give identical positions after 900 steps', () => {
    const run = (): Region => {
      const region = createGameRegion(8)
      region.enqueue({ type: 'bang' })
      for (let s = 0; s < 900; s++) {
        region.step()
      }
      return region
    }
    const a = run()
    const b = run()
    expect(a.bodies.count).toBe(b.bodies.count)
    for (let i = 0; i < a.bodies.count; i++) {
      expect(a.bodies.x[i] === b.bodies.x[i]).toBe(true)
      expect(a.bodies.y[i] === b.bodies.y[i]).toBe(true)
    }
  }, LONG_RUN_TIMEOUT_MS)

  test('the halo inflow mode is deterministic too', () => {
    withKnobs(INFLOW, { mode: 'halos' }, () => {
      const run = (): Region => {
        const region = createGameRegion(8)
        region.enqueue({ type: 'bang' })
        for (let s = 0; s < 900; s++) {
          region.step()
        }
        return region
      }
      const a = run()
      const b = run()
      expect(a.bodies.count).toBe(b.bodies.count)
      for (let i = 0; i < a.bodies.count; i++) {
        expect(a.bodies.x[i] === b.bodies.x[i]).toBe(true)
        expect(a.bodies.y[i] === b.bodies.y[i]).toBe(true)
      }
    })
  }, LONG_RUN_TIMEOUT_MS)
})
