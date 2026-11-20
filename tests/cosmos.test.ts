import { describe, expect, test } from 'bun:test'
import { COSMOS, DISCS, GAME_SIM, PRESSURE } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { QUASAR_ID } from '../src/features/blackHoleJets'
import { collisionsFeature } from '../src/features/collisions'
import { coolingSystem } from '../src/features/cooling'
import { coolLimit, cosmicHubble, cosmicScale, cosmosFeature, cosmosState, drawModes, feedState, planPeriodicCosmos } from '../src/features/cosmos'
import { dustCapFeature } from '../src/features/dustCap'
import { haloRecords } from '../src/features/halos/model'
import { pressureFeature } from '../src/features/pressure'
import { configUniverseDefaults, optionsFromSearch } from '../src/save/boot'
import { universeKey, type UniverseOptions } from '../src/save/format'
import { AutoGravity } from '../src/sim/autoGravity'
import { BarnesHutGravity } from '../src/sim/barnesHut'
import { Bodies, Kind } from '../src/sim/bodies'
import { membersWithin, buildMassGrid, pairsWithin } from '../src/sim/neighbors'
import { wrapDelta, type Period } from '../src/sim/period'
import { Rng } from '../src/sim/rng'
import { bodyStateHash } from '../src/sim/stateHash'
import { parseCosmos } from '../src/ui/params'
import type { ResumeState } from '../src/worker/protocol'
import { createGameRegion, SimHost } from '../src/worker/simHost'

const G = GAME_SIM.G
const EPS = GAME_SIM.softening
const STAR_EPS = Math.max(EPS, DISCS.softening)
const LEGACY_KEY = '2.e27414f3'
const TODAY_SEED1_3000 = '9efdcb269d73beb2'

function forces(b: Bodies): Float64Array[] {
  return [b.ax.slice(0, b.count), b.ay.slice(0, b.count)]
}

function rms(ax: Float64Array, ay: Float64Array): number {
  let s = 0
  for (let i = 0; i < ax.length; i++) {
    s += ax[i] * ax[i] + ay[i] * ay[i]
  }
  return Math.sqrt(s / ax.length)
}

function medianGap(a: Float64Array[], b: Float64Array[]): number {
  const gaps = Array.from(a[0], (_, i) => Math.hypot(a[0][i] - b[0][i], a[1][i] - b[1][i])).sort((p, q) => p - q)
  return gaps[Math.floor(gaps.length / 2)]
}

function maxGap(a: Float64Array[], b: Float64Array[]): number {
  let worst = 0
  for (let i = 0; i < a[0].length; i++) {
    worst = Math.max(worst, Math.hypot(a[0][i] - b[0][i], a[1][i] - b[1][i]))
  }
  return worst
}

function imageSum(b: Bodies, size: number, images: number): Float64Array[] {
  const n = b.count
  const ax = new Float64Array(n)
  const ay = new Float64Array(n)
  const eps2 = EPS * EPS
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (j === i || !(b.mass[j] > 0)) {
        continue
      }
      const bx = wrapDelta(b.x[j] - b.x[i], size)
      const by = wrapDelta(b.y[j] - b.y[i], size)
      for (let p = -images; p <= images; p++) {
        for (let q = -images; q <= images; q++) {
          const dx = bx + p * size
          const dy = by + q * size
          const r2 = dx * dx + dy * dy + eps2
          const f = (G * b.mass[j]) / (r2 * Math.sqrt(r2))
          ax[i] += f * dx
          ay[i] += f * dy
        }
      }
    }
  }
  return [ax, ay]
}

/* bodies in a box of side `size` centred on (cx, cy): two clumps cut by the seams, a field, pairs straddling x = high edge, a few just outside the window, and massless probes */
function seamScene(seed: number, size: number, cx: number, cy: number, massive: number, probes: number): Bodies {
  const rng = new Rng(seed)
  const bodies = new Bodies(massive + probes)
  const half = size / 2
  const clumps = [
    { x: cx + half - 15, y: cy + 0.2 * size },
    { x: cx - 0.1 * size, y: cy - half + 10 },
  ]
  for (let i = 0; i < massive; i++) {
    let x = 0
    let y = 0
    if (i % 3 === 0) {
      const c = clumps[i % 2]
      x = c.x + 30 * rng.gaussian()
      y = c.y + 30 * rng.gaussian()
    } else if (i % 7 === 1) {
      x = cx + half - rng.range(0, 3)
      y = cy + rng.range(-half, half)
    } else if (i % 7 === 2) {
      x = cx - half + rng.range(0, 3)
      y = cy + rng.range(-half, half)
    } else {
      x = cx + rng.range(-half, half)
      y = cy + rng.range(-half, half)
    }
    if (i % 41 === 5) {
      x += size + 2
    }
    bodies.add({ kind: Kind.DarkMatter, x, y, mass: rng.range(0.5, 15) })
  }
  for (let p = 0; p < probes; p++) {
    bodies.add({ kind: Kind.Probe, x: cx + rng.range(-half, half), y: cy + half - rng.range(0, 4), mass: 0 })
  }
  return bodies
}

describe('expansion schedule', () => {
  test('a(t) is 1.12 at 55 s and 5.0 at 40 min, and H is the log-rate of a', () => {
    expect(COSMOS.lateHubble).toBe(3e-4)
    expect(COSMOS.timeOffset).toBe(305)
    expect(cosmicScale(0)).toBe(1)
    expect(cosmicScale(55)).toBeCloseTo(1.12, 2)
    expect(cosmicScale(2400)).toBeCloseTo(5.0, 1)
    for (const t of [0, 55, 600, 2400]) {
      const h = 1e-3
      const numeric = (Math.log(cosmicScale(t + h)) - Math.log(cosmicScale(Math.max(0, t - h)))) / (t + h - Math.max(0, t - h))
      expect(Math.abs(numeric - cosmicHubble(t)) / cosmicHubble(t)).toBeLessThan(1e-4)
    }
  })
})

describe('periodic tree', () => {
  test('at theta 0 it equals the minimum-image direct sum, seams and stragglers included', () => {
    const size = 3000
    const cx = 410
    const cy = -270
    const bodies = seamScene(3, size, cx, cy, 500, 30)
    const tree = new BarnesHutGravity(0)
    Object.assign(tree.periodic, { on: true, size, cx, cy })
    tree.compute(bodies, G, EPS)
    const got = forces(bodies)
    const want = imageSum(bodies, size, 0)
    expect(maxGap(got, want) / rms(want[0], want[1])).toBeLessThan(1e-10)
  })

  /* the minimum image drops the eight outer images: section 10.2 measured that truncation at a median 1.7e-2 (uniform) to 3.8e-4 (clumped) of the rms force */
  test('on a small N it matches the full 3x3-image sum to within the minimum-image truncation, unlike the open tree', () => {
    const size = 1200
    const cx = 0
    const cy = 0
    const bodies = seamScene(9, size, cx, cy, 60, 0)
    const tree = new BarnesHutGravity(0)
    Object.assign(tree.periodic, { on: true, size, cx, cy })
    tree.compute(bodies, G, EPS)
    const periodic = forces(bodies)
    const images = imageSum(bodies, size, 1)
    const scale = rms(images[0], images[1])
    const truncation = medianGap(periodic, images) / scale
    const open = new BarnesHutGravity(0)
    open.compute(bodies, G, EPS)
    const openGap = medianGap(forces(bodies), images) / scale
    expect(truncation).toBeLessThan(0.02)
    expect(openGap).toBeGreaterThan(10 * truncation)
  })

  test('relabelling bodies by whole periods and moving the window leaves the forces unchanged at theta 0', () => {
    const size = 2000
    const bodies = seamScene(4, size, 0, 0, 300, 10)
    const tree = new BarnesHutGravity(0)
    Object.assign(tree.periodic, { on: true, size, cx: 0, cy: 0 })
    tree.compute(bodies, G, EPS)
    const before = forces(bodies)
    for (let i = 0; i < bodies.count; i += 3) {
      bodies.x[i] += size
      bodies.y[i] -= size
    }
    Object.assign(tree.periodic, { cx: 700, cy: -350 })
    tree.compute(bodies, G, EPS)
    expect(maxGap(forces(bodies), before) / rms(before[0], before[1])).toBeLessThan(1e-9)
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

describe('periodic gravity on helper threads', () => {
  test('pooled forces match single-thread bit for bit while the box grows and moves', async () => {
    const serial = new AutoGravity(0, GAME_SIM.theta, { threads: 0 })
    const threaded = new AutoGravity(0, GAME_SIM.theta, { threads: 3, parallelMinMassive: 0 })
    try {
      expect(threaded.helperCount).toBeGreaterThan(0)
      await untilReady(threaded)
      const a = seamScene(21, 3600, 0, 0, 1200, 40)
      const b = seamScene(21, 3600, 0, 0, 1200, 40)
      const boxes = [
        { size: 3600, cx: 0, cy: 0 },
        { size: 3700, cx: 120, cy: -40 },
        { size: 3800, cx: -900, cy: 650 },
        { size: 3900, cx: 1500, cy: 1500 },
      ]
      for (const box of boxes) {
        Object.assign(serial.periodic, { on: true, ...box })
        Object.assign(threaded.periodic, { on: true, ...box })
        serial.compute(a, G, EPS)
        threaded.compute(b, G, EPS)
        for (let i = 0; i < a.count; i++) {
          expect(Object.is(b.ax[i], a.ax[i])).toBe(true)
          expect(Object.is(b.ay[i], a.ay[i])).toBe(true)
        }
      }
      expect(threaded.pooledEvaluations).toBe(boxes.length)
      expect(serial.lastMode).toBe('tree')
      const periodic = forces(a)
      serial.periodic.on = false
      serial.compute(a, G, EPS)
      expect(maxGap(forces(a), periodic) / rms(periodic[0], periodic[1])).toBeGreaterThan(0.1)
    } finally {
      serial.dispose()
      threaded.dispose()
    }
  })
})

describe('the cosmos universe on helper threads', () => {
  test('a banged cosmos run with pooled gravity matches threads off bit for bit', async () => {
    const serial = createGameRegion(6, { threads: 0, cosmos: true })
    const threaded = createGameRegion(6, { threads: 3, cosmos: true })
    const single = serial.solver as AutoGravity
    const pool = threaded.solver as AutoGravity
    try {
      expect(pool.helperCount).toBeGreaterThan(0)
      await untilReady(pool)
      serial.enqueue({ type: 'bang' })
      threaded.enqueue({ type: 'bang' })
      for (let s = 0; s < 450; s++) {
        serial.step()
        threaded.step()
      }
      expect(pool.pooledEvaluations).toBeGreaterThan(400)
      expect(cosmosState(threaded).seamMoves).toBeGreaterThan(0)
      expect(bodyStateHash(threaded.bodies)).toBe(bodyStateHash(serial.bodies))
    } finally {
      single.dispose()
      pool.dispose()
    }
  }, 60_000)
})

function pairEnergy(region: Region, m: number): [number, number] {
  const b = region.bodies
  const size = (region.period() as Period).size
  const dx = wrapDelta(b.x[1] - b.x[0], size)
  const dy = wrapDelta(b.y[1] - b.y[0], size)
  const r = Math.hypot(dx, dy)
  const h = cosmicHubble(region.epochTime())
  const dvx = b.vx[1] - b.vx[0] + h * dx
  const dvy = b.vy[1] - b.vy[0] + h * dy
  return [r, 0.25 * m * (dvx * dvx + dvy * dvy) - (G * m * m) / Math.sqrt(r * r + STAR_EPS * STAR_EPS)]
}

describe('expansion integrator', () => {
  test('a bound pair keeps its separation and energy from the fastest expansion on', () => {
    const region = new Region(1, GAME_SIM, { solver: new BarnesHutGravity(GAME_SIM.theta) })
    region.install(cosmosFeature)
    const m = 100
    const d = 50
    const x0 = 1000
    const y0 = -700
    const v = Math.sqrt((G * 2 * m * d * d) / Math.pow(d * d + STAR_EPS * STAR_EPS, 1.5)) / 2
    const h = cosmicHubble(0)
    region.addBody({ kind: Kind.Star, x: x0 - d / 2, y: y0, vx: h * (d / 2), vy: -v, mass: m })
    region.addBody({ kind: Kind.Star, x: x0 + d / 2, y: y0, vx: -h * (d / 2), vy: v, mass: m })
    const period = (2 * Math.PI * (d / 2)) / v
    const [r0, e0] = pairEnergy(region, m)
    let low = r0
    let high = r0
    const steps = Math.round((10 * period) / GAME_SIM.dt)
    for (let s = 0; s < steps; s++) {
      region.step()
      const [r] = pairEnergy(region, m)
      low = Math.min(low, r)
      high = Math.max(high, r)
    }
    const [, e1] = pairEnergy(region, m)
    expect(Math.abs(e1 - e0) / Math.abs(e0)).toBeLessThan(1e-3)
    expect(low / r0).toBeGreaterThan(0.99)
    expect(high / r0).toBeLessThan(1.01)
    expect(cosmicScale(region.epochTime())).toBeGreaterThan(2)
  }, 60_000)
})

function seamRegion(): Region {
  const region = new Region(5, GAME_SIM, { solver: new BarnesHutGravity(GAME_SIM.theta) })
  region.install(cosmosFeature)
  region.install(collisionsFeature)
  region.install(dustCapFeature)
  region.install(accretionFeature)
  region.install(pressureFeature)
  for (let s = 0; s < 900; s++) {
    region.step()
  }
  const st = cosmosState(region)
  st.cx = 437
  st.cy = -211
  st.lastSeam = region.epochTime()
  region.step()
  return region
}

function highEdge(region: Region): number {
  const box = region.period() as Period
  return box.lowX + box.size
}

function addGrain(region: Region, x: number, y: number, vx = 0): number {
  const id = region.addBody({ kind: Kind.Dust, x, y, vx, vy: 0, mass: 2.5 })
  region.bodies.age[region.bodies.indexOf(id)] = 10
  return id
}

describe('seams', () => {
  test('two gas grains straddling a seam collide and merge at the seam, not mid-box', () => {
    const region = seamRegion()
    const box = region.period() as Period
    expect(cosmicScale(region.epochTime())).toBeGreaterThan(1.05)
    const edge = highEdge(region)
    const y = box.lowY + 0.3 * box.size
    const a = addGrain(region, edge - 0.4, y)
    const b = addGrain(region, edge - box.size + 0.4, y)
    expect(Math.abs(region.bodies.x[region.bodies.indexOf(a)] - region.bodies.x[region.bodies.indexOf(b)])).toBeGreaterThan(box.size - 1)
    region.step()
    const bodies = region.bodies
    expect(bodies.count).toBe(1)
    expect(bodies.mass[0]).toBeCloseTo(5, 9)
    const now = region.period() as Period
    const fromSeam = Math.abs(wrapDelta(bodies.x[0] - (now.lowX + now.size), now.size))
    expect(fromSeam).toBeLessThan(1)
    expect(Math.abs(bodies.x[0] - (now.lowX + now.size / 2))).toBeGreaterThan(now.size / 4)
  })

  test('cooling damps a pair across the seam, and the open rule would not', () => {
    const region = seamRegion()
    const box = region.period() as Period
    const edge = highEdge(region)
    const y = box.lowY + 0.6 * box.size
    const a = addGrain(region, edge - 10, y, 1)
    const b = addGrain(region, edge - box.size + 10, y, -1)
    coolingSystem.update(region, 0.1)
    const bodies = region.bodies
    const gap = bodies.vx[bodies.indexOf(a)] - bodies.vx[bodies.indexOf(b)]
    expect(gap).toBeLessThan(2 - 1e-3)
    const open = new Region(5, GAME_SIM)
    const p = addGrain(open, edge - 10, y, 1)
    const q = addGrain(open, edge - box.size + 10, y, -1)
    coolingSystem.update(open, 0.1)
    expect(open.bodies.vx[open.bodies.indexOf(p)] - open.bodies.vx[open.bodies.indexOf(q)]).toBe(2)
  })

  test('star-birth and dark-mass neighbours are found across the seam', () => {
    const region = seamRegion()
    const box = region.period() as Period
    const edge = highEdge(region)
    const y = box.lowY + 0.25 * box.size
    addGrain(region, edge - 6, y)
    addGrain(region, edge - box.size + 6, y + 3)
    const bodies = region.bodies
    const pairs = pairsWithin(bodies, (i) => bodies.kind[i] === Kind.Dust, 20, box)
    expect(Array.from(pairs)).toEqual([0, 1])
    expect(pairsWithin(bodies, (i) => bodies.kind[i] === Kind.Dust, 20).length).toBe(0)
    const grid = buildMassGrid(bodies, Kind.Dust, 20, box)
    expect(Array.from(membersWithin(grid, bodies, edge - 1, y, 20))).toEqual([0, 1])
  })

  test('gas pressure pushes across the seam', () => {
    const before = PRESSURE.soundSpeed
    PRESSURE.soundSpeed = 2
    try {
      const pressure = pressureFeature.forces?.[0]
      if (pressure === undefined) {
        throw new Error('pressure force missing')
      }
      const pushOn = (withPartner: boolean): number => {
        const region = seamRegion()
        const box = region.period() as Period
        const edge = highEdge(region)
        const y = box.lowY + 0.4 * box.size
        const a = addGrain(region, edge - 2, y)
        if (withPartner) {
          addGrain(region, edge - box.size + 2, y)
        }
        region.bodies.ax.fill(0)
        pressure.apply(region)
        return region.bodies.ax[region.bodies.indexOf(a)]
      }
      expect(pushOn(true)).toBeLessThan(pushOn(false) - 1e-6)
    } finally {
      PRESSURE.soundSpeed = before
    }
  })
})

describe('initial conditions', () => {
  test('the box starts uniform with no net momentum, and gas at today\'s density', () => {
    const plan = planPeriodicCosmos(new Rng(3), COSMOS.gasCount, G)
    let m = 0
    let px = 0
    let py = 0
    let lz = 0
    let gas = 0
    const half = COSMOS.size / 2
    for (let i = 0; i < plan.kind.length; i++) {
      m += plan.mass[i]
      px += plan.mass[i] * plan.vx[i]
      py += plan.mass[i] * plan.vy[i]
      lz += plan.mass[i] * (plan.tx[i] * plan.vy[i] - plan.ty[i] * plan.vx[i])
      gas += plan.kind[i] === Kind.Dust ? 1 : 0
      expect(Math.abs(plan.tx[i])).toBeLessThanOrEqual(half)
      expect(Math.abs(plan.ty[i])).toBeLessThanOrEqual(half)
    }
    expect(Math.abs(px) / m).toBeLessThan(1e-12)
    expect(Math.abs(py) / m).toBeLessThan(1e-12)
    expect(gas).toBe(2292)
    expect(Math.round((900 * COSMOS.size * COSMOS.size) / (Math.PI * 1800 * 1800))).toBe(gas)
    let speed = 0
    for (let i = 0; i < plan.kind.length; i++) {
      speed += plan.mass[i] * Math.hypot(plan.vx[i], plan.vy[i]) * Math.hypot(plan.tx[i], plan.ty[i])
    }
    expect(Math.abs(lz) / speed).toBeLessThan(0.05)
  })

  test('the box is twice the old area at the same density, and its modes stop at a third of the box', () => {
    expect(COSMOS.size * COSMOS.size).toBeCloseTo(2 * 3600 * 3600, -4)
    expect((COSMOS.dmCount * COSMOS.dmMass) / (COSMOS.size * COSMOS.size)).toBeCloseTo((2250 * 15) / (3600 * 3600), 6)
    const modes = drawModes(new Rng(5), G, 0.0027)
    expect(modes.length).toBeGreaterThan(20)
    for (const m of modes) {
      const wave = (2 * Math.PI) / m.k
      expect(wave).toBeGreaterThanOrEqual(COSMOS.minWave - 1e-9)
      expect(wave).toBeLessThanOrEqual(COSMOS.maxWave + 1e-9)
      expect(wave).toBeLessThanOrEqual(COSMOS.size / 2.9)
    }
  })

  test('power per ln k follows k^tilt: each mode carries contrast k^((tilt - 2) / 2) for a fixed draw', () => {
    const flat = { next: (): number => Math.exp(-1), gaussian: (): number => 0 } as unknown as Rng
    const modes = drawModes(flat, G, 0.0027)
    const lo = modes.reduce((p, q) => (q.k < p.k ? q : p))
    const hi = modes.reduce((p, q) => (q.k > p.k ? q : p))
    const ratio = (hi.amp * hi.k) / (lo.amp * lo.k)
    expect(ratio).toBeCloseTo(Math.pow(hi.k / lo.k, 0.5 * COSMOS.tilt - 1), 9)
  })
})

describe('the halo feed', () => {
  test('the box cools no faster than coolRate a^-coolSlope, slower as the box grows', () => {
    expect(coolLimit(10, 1)).toBeCloseTo(10 * COSMOS.coolRate, 9)
    expect(coolLimit(10, 2)).toBeCloseTo(10 * COSMOS.coolRate * Math.pow(2, -COSMOS.coolSlope), 9)
    expect(coolLimit(10, 4)).toBeLessThan(coolLimit(10, 2))
  })
})

function cosmosHost(seed: number, resume?: ResumeState): SimHost {
  const d = configUniverseDefaults()
  return new SimHost({ seed, threads: 0, binaries: d.binaries, halos: d.halos, smbh: d.smbh, keepBirthMass: d.keepBirthMass, envelopeEscapes: d.envelopeEscapes, bhRule: d.bhRule, quasar: d.quasar, cosmos: true, resume })
}

describe('the cosmos switch', () => {
  test('the cosmos is the default, ?cosmos=0 is the legacy universe that runs bit-identical to today', () => {
    const defaults = configUniverseDefaults()
    expect(defaults.cosmos).toBe(true)
    expect(defaults.fate).toBe('lambda')
    expect(optionsFromSearch('?seed=2', defaults).cosmos).toBe(true)
    expect(optionsFromSearch('?seed=2&cosmos=1', defaults).cosmos).toBe(true)
    expect(optionsFromSearch('?seed=2&cosmos=0', defaults).cosmos).toBe(false)
    expect(optionsFromSearch('?seed=2&cosmos=false', defaults).cosmos).toBe(false)
    expect(universeKey(2, { ...defaults, cosmos: false })).toBe(LEGACY_KEY)
    expect(parseCosmos('?cosmos=1')).toBe(true)
    expect(parseCosmos('?cosmos=0')).toBe(false)
    expect(parseCosmos('?cosmos=false')).toBe(false)
    expect(parseCosmos('?seed=3')).toBeUndefined()
    expect(createGameRegion(1, { threads: 0 }).cosmic).not.toBeNull()
    const region = createGameRegion(1, { threads: 0, cosmos: false })
    expect(region.cosmic).toBeNull()
    region.enqueue({ type: 'bang' })
    for (let s = 0; s < 3000; s++) {
      region.step()
    }
    expect(bodyStateHash(region.bodies)).toBe(TODAY_SEED1_3000)
  }, 60_000)

  test('a universe key names one universe: the cosmos and the legacy never share a key, and Lambda keys are unchanged', () => {
    const defaults = configUniverseDefaults()
    const legacy: UniverseOptions = { ...defaults, cosmos: false }
    const box: UniverseOptions = { ...defaults, cosmos: true }
    const variants: UniverseOptions[] = [
      legacy,
      { ...legacy, halos: true },
      box,
      { ...box, halos: true },
      { ...box, fate: 'freeze' },
      { ...box, fate: 'crunch' },
      { ...box, fate: 'rip' },
    ]
    const keys = new Set<string>()
    for (const seed of [1, 2, 3]) {
      for (const options of variants) {
        keys.add(universeKey(seed, options))
      }
    }
    expect(keys.size).toBe(3 * variants.length)
    expect(universeKey(2, legacy).startsWith('2.c')).toBe(false)
    expect(universeKey(2, box).startsWith('2.c')).toBe(true)
    expect(universeKey(2, { ...box, fate: 'lambda' })).toBe(universeKey(2, box))
  })

  test('on, the page defaults still get halos, the quasar rule and the tree, with no wall or inflow', () => {
    const host = cosmosHost(4)
    const region = host.region
    expect(region.cosmic).not.toBeNull()
    expect(region.installed).toContain('cosmos')
    expect(region.installed).toContain('halos')
    expect(region.installed).toContain('smbh')
    expect(region.installed).not.toContain('expansion')
    expect(region.installed).not.toContain('inflow')
    expect(region.featureState[QUASAR_ID]).toBe(true)
    host.handle({ type: 'command', command: { type: 'bang' } })
    for (let s = 0; s < 60; s++) {
      region.step()
    }
    expect((region.solver as AutoGravity).lastMode).toBe('tree')
    expect((region.solver as AutoGravity).periodic.on).toBe(true)
    let gas = 0
    for (let i = 0; i < region.bodies.count; i++) {
      gas += region.bodies.kind[i] === Kind.Dust ? 1 : 0
    }
    expect(gas).toBe(COSMOS.gasCount)
    expect(feedState(region).pool).toBeCloseTo((COSMOS.dmCount * COSMOS.dmMass) / COSMOS.darkPerBaryon - COSMOS.gasCount * 2.5, 9)
  })
})

describe('cosmos resume is exact', () => {
  const SAVE_STEP = 5400
  const RESUME_STEP = 6300

  function runTo(host: SimHost, steps: number): void {
    while (host.region.steps < steps) {
      host.region.step()
    }
  }

  test('a save after seam moves, with live halos and gas still cooling, continues bit for bit', () => {
    const straight = cosmosHost(2)
    straight.handle({ type: 'command', command: { type: 'bang' } })
    runTo(straight, RESUME_STEP)
    const expected = bodyStateHash(straight.region.bodies)

    const live = cosmosHost(2)
    live.handle({ type: 'command', command: { type: 'bang' } })
    runTo(live, SAVE_STEP)
    const feed = feedState(live.region)
    const cooling = Object.values(feed.owed).reduce((s, v) => s + v, 0)
    expect(cosmosState(live.region).seamMoves).toBeGreaterThan(0)
    expect(haloRecords(live.region).length).toBeGreaterThan(0)
    expect(cooling).toBeGreaterThan(0)
    const save = structuredClone(live.takeSave(0))

    const resumed = cosmosHost(2, { snapshot: save.snapshot, host: save.host })
    expect(resumed.region.steps).toBe(SAVE_STEP)
    runTo(resumed, RESUME_STEP)
    expect(bodyStateHash(resumed.region.bodies)).toBe(expected)
  }, 120_000)
})
