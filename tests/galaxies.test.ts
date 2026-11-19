import { describe, expect, test, afterAll, beforeAll } from 'bun:test'
import { pinLegacyKnobs } from './legacy-knobs'
import { BLACK_HOLE, COOLING, GAME_SIM, INFLOW, STAR_FORMATION } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { bangEpoch } from '../src/features/bang'
import { collisionsFeature } from '../src/features/collisions'
import { applyHaloDrag } from '../src/features/cooling'
import { dustCapFeature } from '../src/features/dustCap'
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

let unpinLegacy: () => void = () => {}
beforeAll(() => {
  unpinLegacy = pinLegacyKnobs()
})
afterAll(() => {
  unpinLegacy()
})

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
      const region = createGameRegion(3, { cosmos: false })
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

describe('bound halo inflow', () => {
  test('every parcel spawned in bound mode moves slower than the escape speed of its halo, relative to the halo mean velocity', () => {
    withKnobs(INFLOW, { mode: 'halos', speedMode: 'bound' }, () => {
      const region = createGameRegion(3, { cosmos: false })
      const parcels: InflowParcel[] = []
      region.events.on('inflowSpawn', (event) => {
        parcels.push(...event.parcels)
      })
      region.enqueue({ type: 'bang' })
      for (let s = 0; s < 900; s++) {
        region.step()
      }
      expect(parcels.length).toBeGreaterThan(0)
      for (const p of parcels) {
        const distance = Math.hypot(p.x - p.cx, p.y - p.cy)
        const relative = Math.hypot(p.vx - p.hvx, p.vy - p.hvy)
        const escape = Math.sqrt((2 * region.config.G * p.haloMass) / distance)
        expect(relative).toBeLessThan(escape)
      }
    })
  }, LONG_RUN_TIMEOUT_MS)
})

describe('black hole capture', () => {
  function holeAndStar(starVx: number): Region {
    const region = new Region(31, GAME_SIM).install(collisionsFeature).install(dustCapFeature).install(accretionFeature)
    region.addBody({ kind: Kind.BlackHole, x: 0, y: 0, mass: 200 })
    region.addBody({ kind: Kind.Star, x: -9, y: 0, vx: starVx, vy: 0, mass: 12 })
    return region
  }

  test('with absorbStick 1 a fast star passes through the hole and a slow one is absorbed with mass conserved', () => {
    withKnobs(BLACK_HOLE, { absorbStick: 1, radiusScale: 1 }, () => {
      const fast = holeAndStar(40)
      for (let s = 0; s < 40; s++) {
        fast.step()
      }
      expect(fast.bodies.count).toBe(2)
      expect(fast.bodies.kind[fast.bodies.indexOf(1)]).toBe(Kind.BlackHole)
      expect(fast.bodies.mass[fast.bodies.indexOf(1)]).toBe(200)
      const star = fast.bodies.indexOf(2)
      expect(fast.bodies.kind[star]).toBe(Kind.Star)
      expect(fast.bodies.x[star]).toBeGreaterThan(0)

      const slow = holeAndStar(0.5)
      slow.step()
      expect(slow.bodies.count).toBe(1)
      expect(slow.bodies.kind[0]).toBe(Kind.BlackHole)
      expect(Math.abs(slow.bodies.totalMass() - 212)).toBeLessThan(1e-9)
    })
  })

  test('with absorbStick 0 a slow star touching a hole is not absorbed, while absorbStick 1 absorbs the same pair', () => {
    withKnobs(BLACK_HOLE, { absorbStick: 0, radiusScale: 1 }, () => {
      const held = holeAndStar(0.5)
      held.step()
      expect(held.bodies.count).toBe(2)
      expect(held.bodies.kind[held.bodies.indexOf(2)]).toBe(Kind.Star)
      expect(held.bodies.mass[held.bodies.indexOf(1)]).toBe(200)
    })
    withKnobs(BLACK_HOLE, { absorbStick: 1, radiusScale: 1 }, () => {
      const control = holeAndStar(0.5)
      control.step()
      expect(control.bodies.count).toBe(1)
    })
  })
})

describe('halo drag', () => {
  function haloAndGas(seed: number): Region {
    const region = new Region(seed, { G: 0, dt: 1 / 30, softening: 4 })
    const rng = new Rng(seed)
    for (let k = 0; k < 40; k++) {
      const [x, y] = discPoint(rng, 5)
      region.addBody({ kind: Kind.DarkMatter, x, y, vx: 2 + rng.gaussian(), vy: rng.gaussian(), mass: 15 })
    }
    for (let k = 0; k < 30; k++) {
      const [x, y] = discPoint(rng, 5)
      const id = region.addBody({ kind: Kind.Dust, x, y, vx: 3 * rng.gaussian(), vy: 3 * rng.gaussian(), mass: 2.5 })
      region.bodies.age[region.bodies.indexOf(id)] = 5
    }
    return region
  }

  function scaleOf(b: Bodies): number {
    let s = 0
    for (let i = 0; i < b.count; i++) {
      s += b.mass[i] * Math.hypot(b.vx[i], b.vy[i])
    }
    return s
  }

  for (const mode of ['full', 'radial'] as const) {
    test(`${mode} halo drag conserves total momentum to 1e-9 relative`, () => {
      withKnobs(COOLING, { haloDrag: 0.5, haloDragMode: mode }, () => {
        const region = haloAndGas(41)
        const b = region.bodies
        const before = b.momentum()
        const scale = scaleOf(b)
        applyHaloDrag(region, 0.1)
        const after = b.momentum()
        expect(Math.hypot(after.px - before.px, after.py - before.py)).toBeLessThanOrEqual(1e-9 * scale)
      })
    })
  }

  test('radial halo drag leaves the velocity perpendicular to the direction of the halo centre unchanged', () => {
    withKnobs(COOLING, { haloDrag: 0.5, haloDragMode: 'radial' }, () => {
      const region = haloAndGas(42)
      const b = region.bodies
      let mass = 0
      let cx = 0
      let cy = 0
      for (let k = 0; k < b.count; k++) {
        if (b.kind[k] === Kind.DarkMatter) {
          mass += b.mass[k]
          cx += b.mass[k] * b.x[k]
          cy += b.mass[k] * b.y[k]
        }
      }
      cx /= mass
      cy /= mass

      const gas: number[] = []
      for (let i = 0; i < b.count; i++) {
        if (b.kind[i] === Kind.Dust) {
          gas.push(i)
        }
      }
      const perpendicular = (i: number): [number, number] => {
        const rx = cx - b.x[i]
        const ry = cy - b.y[i]
        const d = Math.hypot(rx, ry)
        const ux = rx / d
        const uy = ry / d
        const along = b.vx[i] * ux + b.vy[i] * uy
        return [b.vx[i] - along * ux, b.vy[i] - along * uy]
      }
      const before = gas.map(perpendicular)
      const vxBefore = gas.map((i) => b.vx[i])
      applyHaloDrag(region, 0.1)
      gas.forEach((i, k) => {
        const [px, py] = perpendicular(i)
        expect(Math.abs(px - before[k][0])).toBeLessThan(1e-9)
        expect(Math.abs(py - before[k][1])).toBeLessThan(1e-9)
      })
      expect(gas.some((i, k) => Math.abs(b.vx[i] - vxBefore[k]) > 1e-6)).toBe(true)
    })
  })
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
