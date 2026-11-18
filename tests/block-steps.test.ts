import { afterAll, describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { Region, type RegionConfig } from '../src/engine/region'
import { expansionFeature } from '../src/features/expansion'
import { AutoGravity } from '../src/sim/autoGravity'
import { BarnesHutGravity } from '../src/sim/barnesHut'
import { Kind, type BodyInit } from '../src/sim/bodies'
import { alignedRung, gravityRung, type BlockSettings } from '../src/sim/blockSteps'
import { DirectGravity } from '../src/sim/gravity'
import { Rng } from '../src/sim/rng'

const COLUMNS = ['id', 'kind', 'flags', 'seed', 'x', 'y', 'vx', 'vy', 'ax', 'ay', 'mass', 'radius', 'age', 'water', 'tilt', 'spin'] as const
const CONFIG: RegionConfig = { G: 1, dt: 1 / 30, softening: 0.5 }
const ORBIT_CONFIG: RegionConfig = { G: 1, dt: 1 / 30, softening: 0.01 }
const BLOCKS: BlockSettings = { eta: 0.25, maxRung: 3, speedEta: Infinity }
const ROUND_ZERO: BlockSettings = { eta: 0.25, maxRung: 0, speedEta: Infinity }
const TWO_PI = 2 * Math.PI

function cloud(seed: number, count: number): BodyInit[] {
  const rng = new Rng(seed)
  const out: BodyInit[] = []
  for (let i = 0; i < count; i++) {
    out.push({
      kind: Kind.DarkMatter,
      x: rng.range(-300, 300),
      y: rng.range(-300, 300),
      vx: rng.range(-0.5, 0.5),
      vy: rng.range(-0.5, 0.5),
      mass: 1 + rng.next() * 20,
    })
  }
  return out
}

function makeRegion(config: RegionConfig, bodies: BodyInit[], solver: AutoGravity | DirectGravity, blocks: BlockSettings | null): Region {
  const region = new Region(7, config, { solver, blocks })
  region.install(expansionFeature())
  for (const body of bodies) {
    region.addBody(body)
  }
  return region
}

function fingerprint(region: Region): string {
  const hash = createHash('sha256')
  const b = region.bodies
  for (const name of COLUMNS) {
    const arr = b[name] as ArrayBufferView & { BYTES_PER_ELEMENT: number }
    hash.update(Buffer.from(arr.buffer, arr.byteOffset, b.count * arr.BYTES_PER_ELEMENT))
  }
  return hash.digest('hex')
}

function binaryOrbit(config: RegionConfig, blocks: BlockSettings, seed: number, heavy: number, r: number): Region {
  const region = new Region(seed, config, { solver: new DirectGravity(), blocks })
  const v = Math.sqrt((config.G * heavy * r * r) / (r * r + config.softening * config.softening) ** 1.5)
  region.addBody({ kind: Kind.BlackHole, x: 0, y: 0, vx: 0, vy: 0, mass: heavy })
  region.addBody({ kind: Kind.Star, x: r, y: 0, vx: 0, vy: v, mass: 1 })
  return region
}

async function untilReady(solver: AutoGravity): Promise<void> {
  const limit = performance.now() + 10000
  while (!solver.poolReady) {
    if (performance.now() > limit) {
      throw new Error('gravity helpers did not start')
    }
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
}

const solvers: AutoGravity[] = []
afterAll(() => {
  for (const solver of solvers) {
    solver.dispose()
  }
})

describe('block steps: rung helpers', () => {
  test('gravityRung picks the coarsest rung the natural timestep allows', () => {
    expect(gravityRung(0, 0, 1 / 30, 1, BLOCKS)).toBe(3)
    expect(gravityRung(1e6, 0, 1 / 30, 1, BLOCKS)).toBe(0)
    expect(gravityRung(1e-4, 0, 1 / 30, 1, { eta: 0.25, maxRung: 2, speedEta: Infinity })).toBe(2)
  })

  test('gravityRung also caps the rung by speed relative to softening', () => {
    const speed: BlockSettings = { eta: 0.25, maxRung: 3, speedEta: 0.25 }
    expect(gravityRung(0, 100, 1 / 30, 4, speed)).toBe(1)
    expect(gravityRung(0, 0.01, 1 / 30, 4, speed)).toBe(3)
    expect(gravityRung(0, 100, 1 / 30, 4, { ...speed, speedEta: Infinity })).toBe(3)
  })

  test('alignedRung caps a rung at the largest power of two dividing the step', () => {
    expect(alignedRung(8, 3)).toBe(3)
    expect(alignedRung(4, 3)).toBe(2)
    expect(alignedRung(6, 3)).toBe(1)
    expect(alignedRung(5, 3)).toBe(0)
    expect(alignedRung(16, 2)).toBe(2)
  })
})

describe('block steps: subset gravity', () => {
  test('masked tree evaluation equals the full evaluation bit for bit', () => {
    const rng = new Rng(11)
    const count = 800
    const region = makeRegion(CONFIG, cloud(5, count), new AutoGravity(1, 1.3), null)
    const b = region.bodies
    for (let i = 0; i < count; i += 37) {
      b.mass[i] = 0
    }
    const solver = new BarnesHutGravity(1.3)
    solver.compute(b, CONFIG.G, CONFIG.softening)
    const fullX = b.ax.slice(0, count)
    const fullY = b.ay.slice(0, count)
    const mask = new Uint8Array(count)
    for (let i = 0; i < count; i++) {
      mask[i] = rng.next() < 0.2 ? 1 : 0
    }
    const ox = new Float64Array(count)
    const oy = new Float64Array(count)
    solver.computeDue(b, CONFIG.G, CONFIG.softening, mask, ox, oy)
    let checked = 0
    for (let i = 0; i < count; i++) {
      if (mask[i] === 1) {
        expect(Object.is(ox[i], fullX[i])).toBe(true)
        expect(Object.is(oy[i], fullY[i])).toBe(true)
        checked++
      } else {
        expect(ox[i]).toBe(0)
      }
    }
    expect(checked).toBeGreaterThan(100)
  })

  test('direct subset equals the direct full evaluation to rounding', () => {
    const count = 120
    const region = makeRegion(CONFIG, cloud(9, count), new DirectGravity(), null)
    const b = region.bodies
    const solver = new DirectGravity()
    solver.compute(b, CONFIG.G, CONFIG.softening)
    const fullX = b.ax.slice(0, count)
    const fullY = b.ay.slice(0, count)
    const mask = new Uint8Array(count).fill(1)
    const ox = new Float64Array(count)
    const oy = new Float64Array(count)
    solver.computeDue(b, CONFIG.G, CONFIG.softening, mask, ox, oy)
    for (let i = 0; i < count; i++) {
      expect(Math.abs(ox[i] - fullX[i])).toBeLessThanOrEqual(1e-12 * Math.max(1, Math.abs(fullX[i])))
      expect(Math.abs(oy[i] - fullY[i])).toBeLessThanOrEqual(1e-12 * Math.max(1, Math.abs(fullY[i])))
    }
  })
})

describe('block steps: oracle and determinism', () => {
  test('rung cap 0 reproduces the fixed-step state exactly, with adds and removes mid-run', () => {
    const bodies = cloud(3, 300)
    const off = makeRegion(CONFIG, bodies, new AutoGravity(1, 1.3), null)
    const on = makeRegion(CONFIG, bodies, new AutoGravity(1, 1.3), ROUND_ZERO)
    solvers.push(off.solver as AutoGravity, on.solver as AutoGravity)
    for (let s = 1; s <= 160; s++) {
      if (s === 40) {
        off.addBody({ kind: Kind.Star, x: 20, y: -15, vx: 0.3, vy: 0.1, mass: 12 })
        on.addBody({ kind: Kind.Star, x: 20, y: -15, vx: 0.3, vy: 0.1, mass: 12 })
      }
      if (s === 80) {
        off.removeBody(5)
        on.removeBody(5)
      }
      off.step()
      on.step()
    }
    expect(fingerprint(on)).toBe(fingerprint(off))
  })

  test('snapshot restore mid-block continues identically', () => {
    const bodies = cloud(4, 200)
    const first = makeRegion(CONFIG, bodies, new AutoGravity(1, 1.3), BLOCKS)
    solvers.push(first.solver as AutoGravity)
    for (let s = 0; s < 45; s++) {
      first.step()
    }
    const snap = first.snapshot()
    const second = makeRegion(CONFIG, bodies, new AutoGravity(1, 1.3), BLOCKS)
    solvers.push(second.solver as AutoGravity)
    second.restore(snap)
    for (let s = 0; s < 60; s++) {
      first.step()
      second.step()
    }
    expect(fingerprint(second)).toBe(fingerprint(first))
  })

  test('same seed and same edits give the same state twice with block steps on', () => {
    const run = (): string => {
      const region = makeRegion(CONFIG, cloud(12, 220), new AutoGravity(1, 1.3), BLOCKS)
      solvers.push(region.solver as AutoGravity)
      for (let s = 1; s <= 200; s++) {
        if (s === 50) {
          region.bodies.vx[4] += 3
          region.bodies.vy[9] -= 2
        }
        if (s === 90) {
          region.addBody({ kind: Kind.Star, x: 10, y: 5, vx: -0.2, vy: 0.4, mass: 8 })
        }
        if (s === 120) {
          region.removeBody(7)
        }
        region.step()
      }
      return fingerprint(region)
    }
    expect(run()).toBe(run())
  })

  test('threads on equals threads off with block steps on, and the pool is used', async () => {
    const bodies = cloud(6, 900)
    const serial = makeRegion(CONFIG, bodies, new AutoGravity(1, 1.3, { threads: 0 }), BLOCKS)
    const threaded = makeRegion(CONFIG, bodies, new AutoGravity(1, 1.3, { threads: 3 }), BLOCKS)
    solvers.push(serial.solver as AutoGravity, threaded.solver as AutoGravity)
    await untilReady(threaded.solver as AutoGravity)
    for (let s = 0; s < 150; s++) {
      serial.step()
      threaded.step()
    }
    expect((threaded.solver as AutoGravity).pooledEvaluations).toBeGreaterThan(0)
    expect(fingerprint(threaded)).toBe(fingerprint(serial))
  })
})

describe('block steps: velocity edits and speed', () => {
  test('a body kicked mid-block is re-evaluated on the next boundary', () => {
    const config: RegionConfig = { G: 1, dt: 1 / 30, softening: 4 }
    const region = binaryOrbit(config, BLOCKS, 2, 10000, 50)
    const b = region.bodies
    for (let s = 0; s < 3; s++) {
      region.step()
    }
    expect(b.rung[1]).toBeGreaterThan(0)
    expect(b.nextStep[1]).toBeGreaterThan(region.steps)
    b.vx[1] += 0.5
    b.vy[1] -= 0.25
    region.step()
    expect(b.rung[1]).toBe(0)
    expect(b.nextStep[1]).toBe(b.lastStep[1] + 1)
    const held = [b.heldX[1], b.heldY[1]]
    new DirectGravity().compute(b, config.G, config.softening)
    expect(Math.abs(held[0] - b.ax[1])).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(b.ax[1])))
    expect(Math.abs(held[1] - b.ay[1])).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(b.ay[1])))
  })

  test('a fast body on its own gets a fast rung, not the coarsest one', () => {
    const config: RegionConfig = { G: 1, dt: 1 / 30, softening: 4 }
    const fast = new Region(5, config, { solver: new DirectGravity(), blocks: { eta: 0.25, maxRung: 3, speedEta: 0.25 } })
    fast.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 10, vy: 0, mass: 1 })
    const coarse = new Region(5, config, { solver: new DirectGravity(), blocks: { eta: 0.25, maxRung: 3, speedEta: Infinity } })
    coarse.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 10, vy: 0, mass: 1 })
    for (let s = 0; s < 8; s++) {
      fast.step()
      coarse.step()
    }
    expect(fast.bodies.rung[0]).toBe(1)
    expect(coarse.bodies.rung[0]).toBe(3)
  })
})

describe('block steps: physics sanity', () => {
  test('two-body circular orbit stays bound with a period error under 1% over 10 orbits', () => {
    const region = new Region(1, ORBIT_CONFIG, { solver: new DirectGravity(), blocks: BLOCKS })
    const heavy = 1000
    const light = 1
    const r = 100
    const vRel = Math.sqrt((ORBIT_CONFIG.G * (heavy + light)) / r)
    region.addBody({ kind: Kind.BlackHole, x: 0, y: 0, vx: 0, vy: 0, mass: heavy })
    region.addBody({ kind: Kind.Star, x: r, y: 0, vx: 0, vy: vRel, mass: light })
    const b = region.bodies
    const period = TWO_PI * Math.sqrt((r * r * r) / (ORBIT_CONFIG.G * (heavy + light)))
    let total = 0
    let previous = 0
    let turns = 0
    let tenthTurnTime = 0
    let maxRung = 0
    let maxSeparation = 0
    const steps = Math.round((10.2 * period) / ORBIT_CONFIG.dt)
    for (let s = 1; s <= steps; s++) {
      region.step()
      const dx = b.x[1] - b.x[0]
      const dy = b.y[1] - b.y[0]
      const theta = Math.atan2(dy, dx)
      let delta = theta - previous
      if (delta < -Math.PI) {
        delta += TWO_PI
      } else if (delta > Math.PI) {
        delta -= TWO_PI
      }
      previous = theta
      const before = Math.floor(total / TWO_PI)
      total += delta
      if (Math.floor(total / TWO_PI) > before && turns < 10) {
        turns++
        if (turns === 10) {
          tenthTurnTime = region.time
        }
      }
      maxRung = Math.max(maxRung, b.rung[0], b.rung[1])
      maxSeparation = Math.max(maxSeparation, Math.hypot(dx, dy))
    }
    const measured = tenthTurnTime / 10
    expect(turns).toBe(10)
    expect(Math.abs(measured - period) / period).toBeLessThan(0.01)
    expect(maxRung).toBeGreaterThanOrEqual(2)
    expect(maxSeparation).toBeLessThan(r * 1.02)
  })

  test('a light body orbiting a heavy black hole gains no energy over 10 orbits, on rung 2', () => {
    const config: RegionConfig = { G: 1, dt: 1 / 30, softening: 4 }
    const region = new Region(2, config, { solver: new DirectGravity(), blocks: BLOCKS })
    const heavy = 10000
    const r = 50
    const v = Math.sqrt((config.G * heavy * r * r) / (r * r + config.softening * config.softening) ** 1.5)
    region.addBody({ kind: Kind.BlackHole, x: 0, y: 0, vx: 0, vy: 0, mass: heavy })
    region.addBody({ kind: Kind.Star, x: r, y: 0, vx: 0, vy: v, mass: 1 })
    const e0 = region.totalEnergy()
    const period = TWO_PI * Math.sqrt((r * r * r) / (config.G * heavy))
    const steps = Math.round((10 * period) / config.dt)
    const perOrbit = Math.round(period / config.dt)
    const means: number[] = []
    let sum = 0
    let count = 0
    let worst = 0
    let maxRung = 0
    for (let s = 1; s <= steps; s++) {
      region.step()
      maxRung = Math.max(maxRung, region.bodies.rung[1])
      const e = region.totalEnergy()
      worst = Math.max(worst, Math.abs(e - e0) / Math.abs(e0))
      sum += e
      count++
      if (count === perOrbit) {
        means.push(sum / count)
        sum = 0
        count = 0
      }
    }
    const drift = Math.abs(means[means.length - 1] - means[0]) / Math.abs(e0)
    expect(maxRung).toBeGreaterThanOrEqual(1)
    expect(drift).toBeLessThan(1e-3)
    expect(worst).toBeLessThan(1e-2)
  })

  test('a two-body orbit keeps its energy within 1e-3 over 1000 orbits', () => {
    const config: RegionConfig = { G: 1, dt: 1 / 30, softening: 4 }
    const heavy = 1000
    const r = 50
    const region = binaryOrbit(config, BLOCKS, 21, heavy, r)
    const e0 = region.totalEnergy()
    const period = TWO_PI * Math.sqrt((r * r * r) / (config.G * heavy))
    const steps = Math.round((1000 * period) / config.dt)
    let worst = 0
    let maxRung = 0
    for (let s = 1; s <= steps; s++) {
      region.step()
      maxRung = Math.max(maxRung, region.bodies.rung[1])
      if (s % 10 === 0) {
        worst = Math.max(worst, Math.abs(region.totalEnergy() - e0) / Math.abs(e0))
      }
    }
    expect(maxRung).toBeGreaterThanOrEqual(1)
    expect(worst).toBeLessThan(1e-3)
  })

  test('an eccentric orbit crossing the rung thresholds keeps its energy and changes rung', () => {
    const config: RegionConfig = { G: 1, dt: 1 / 30, softening: 4 }
    const region = new Region(3, config, { solver: new DirectGravity(), blocks: BLOCKS })
    const heavy = 1000
    const rp = 3
    region.addBody({ kind: Kind.BlackHole, x: 0, y: 0, vx: 0, vy: 0, mass: heavy })
    region.addBody({ kind: Kind.Star, x: rp, y: 0, vx: 0, vy: 17, mass: 1 })
    const e0 = region.totalEnergy()
    let worst = 0
    let changes = 0
    let maxRung = 0
    let minRung = 3
    let previousRung = region.bodies.rung[1]
    for (let s = 1; s <= 900; s++) {
      region.step()
      const rung = region.bodies.rung[1]
      maxRung = Math.max(maxRung, rung)
      minRung = Math.min(minRung, rung)
      if (rung !== previousRung) {
        changes++
        previousRung = rung
      }
      worst = Math.max(worst, Math.abs(region.totalEnergy() - e0) / Math.abs(e0))
    }
    expect(changes).toBeGreaterThan(2)
    expect(maxRung).toBe(2)
    expect(minRung).toBe(0)
    expect(worst).toBeLessThan(1e-2)
  })

  test('a mid-block kind flip forces a fresh rung and stays close to the unflipped run', () => {
    const bodies = cloud(8, 200)
    const plain = makeRegion(CONFIG, bodies, new AutoGravity(1, 1.3), BLOCKS)
    const flipped = makeRegion(CONFIG, bodies, new AutoGravity(1, 1.3), BLOCKS)
    solvers.push(plain.solver as AutoGravity, flipped.solver as AutoGravity)
    const target = 3
    for (let s = 1; s <= 7; s++) {
      plain.step()
      flipped.step()
    }
    flipped.bodies.kind[target] = Kind.Dust
    flipped.step()
    expect(flipped.bodies.rung[target]).toBe(0)
    plain.step()
    for (let s = 0; s < 60; s++) {
      plain.step()
      flipped.step()
    }
    let worst = 0
    for (let i = 0; i < plain.bodies.count; i++) {
      worst = Math.max(worst, Math.abs(plain.bodies.x[i] - flipped.bodies.x[i]), Math.abs(plain.bodies.y[i] - flipped.bodies.y[i]))
    }
    expect(worst).toBeLessThan(1e-3)
  })
})
