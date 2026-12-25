import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { GAME_SIM, PLANET_SYSTEMS, ROGUE, STRIP } from '../src/config'
import type { SimEvent } from '../src/engine/events'
import { Region } from '../src/engine/region'
import { accretionFeature, ignite } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import {
  NO_ROGUE,
  planetLedger,
  planetRetention,
  planetSystemsFeature,
  recordOf,
  stripReach,
  SYSTEM_COMPONENT,
  type SystemRecord,
} from '../src/features/planetSystems'
import { tearingX } from '../src/features/planetSystems/strip'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { METALS } from '../src/features/metals'
import { setFuel } from '../src/features/stellarFuel'
import { Bodies, Flag, Kind } from '../src/sim/bodies'
import { AutoGravity, TREE_THRESHOLD } from '../src/sim/autoGravity'
import { engulfX, giantEngulfX } from '../src/systems'
import { FORMATION_MAX } from '../src/systems/formation'
import { generateSystem } from '../src/systems/generate'
import { starSystemSeed, systemOfStar } from '../src/systems/seed'
import type { PlanetSpec } from '../src/systems/types'
import { frameTransferables } from '../src/worker/protocol'
import { createGameRegion, SimHost } from '../src/worker/simHost'
import { noWindHooks } from './mass-ledger'

const FRAME_MS = 1000 / 60
const TICK_STEPS = Math.round(1 / STRIP.rateHz / GAME_SIM.dt)
const ORIGINAL_MAX_ACTIVE = ROGUE.maxActive
const ORIGINAL_K = STRIP.k
const ORIGINAL_SCALE = STRIP.scale

beforeEach(() => {
  Object.assign(STRIP, { scale: 1 })
})

afterEach(() => {
  Object.assign(ROGUE, { maxActive: ORIGINAL_MAX_ACTIVE })
  Object.assign(STRIP, { k: ORIGINAL_K, scale: ORIGINAL_SCALE })
})

function regionWith(seed: number): Region {
  return new Region(seed, GAME_SIM)
    .install(collisionsFeature)
    .install(dustCapFeature)
    .install(accretionFeature)
    .install(stellarEvolutionFeature)
    .install(planetSystemsFeature)
}

function seedWithPlanets(min: number): number {
  for (let seed = 1; ; seed++) {
    if (systemOfStar(seed, 1).planets.length >= min) {
      return seed
    }
  }
}

function addBornStar(region: Region, x: number, y: number, mass: number, mature = true): number {
  const id = region.addBody({ kind: Kind.Dust, x, y, mass })
  region.bodies.metal[region.bodies.indexOf(id)] = mass * METALS.solar
  ignite(region, region.bodies.indexOf(id), 'pairs')
  const record = recordOf(region, id)
  if (mature && record !== undefined) {
    setRecord(region, id, { ...record, bornAt: region.time - FORMATION_MAX })
  }
  return id
}

function addPassiveStar(region: Region, x: number, y: number, mass: number): number {
  return region.addBody({ kind: Kind.Star, x, y, mass })
}

function stepFor(region: Region, steps: number): SimEvent[] {
  const out: SimEvent[] = []
  for (let s = 0; s < steps; s++) {
    region.step()
    out.push(...region.events.drain())
  }
  return out
}

function stepUntil(region: Region, done: () => boolean, max: number): SimEvent[] {
  const out: SimEvent[] = []
  for (let s = 0; s < max && !done(); s++) {
    region.step()
    out.push(...region.events.drain())
  }
  return out
}

function indexOfKind(region: Region, kind: number): number {
  const { bodies } = region
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === kind) {
      return i
    }
  }
  return -1
}

function rogueIds(region: Region): number[] {
  const { bodies } = region
  const out: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    if ((bodies.flags[i] & Flag.Rogue) !== 0) {
      out.push(bodies.id[i])
    }
  }
  return out
}

function maskOf(planets: PlanetSpec[], predicate: (planet: PlanetSpec) => boolean): number {
  let mask = 0
  for (const planet of planets) {
    if (predicate(planet)) {
      mask |= 1 << planet.index
    }
  }
  return mask >>> 0
}

function setRecord(region: Region, id: number, record: SystemRecord): void {
  region.component<SystemRecord>(SYSTEM_COMPONENT).set(id, record)
}

function distance(region: Region, a: number, b: number): number {
  const { bodies } = region
  const i = bodies.indexOf(a)
  const j = bodies.indexOf(b)
  return Math.hypot(bodies.x[j] - bodies.x[i], bodies.y[j] - bodies.y[i])
}

describe('planet systems: ids and inheritance', () => {
  noWindHooks()

  test('a new star gets sysId equal to its own id, with no losses', () => {
    const region = regionWith(7)
    const id = addBornStar(region, 0, 0, 12, false)
    expect(recordOf(region, id)).toEqual({ sysId: id, mask: 0, cut: 0, rogueIdx: NO_ROGUE, bornAt: region.time, bornZ: 1, barren: 0, life: [] })
  })

  test('a star-star merger gives the remnant the more massive participant system', () => {
    const region = regionWith(11)
    const heavy = addBornStar(region, 0, 0, 20)
    const light = addBornStar(region, 0, 0, 14)
    setRecord(region, heavy, { sysId: heavy, mask: 0, cut: 0.05, rogueIdx: NO_ROGUE })
    stepFor(region, 2)
    const remnant = region.bodies.id[indexOfKind(region, Kind.Star)]
    expect(region.bodies.mass[region.bodies.indexOf(remnant)]).toBeCloseTo(34, 6)
    expect(recordOf(region, remnant)).toEqual({ sysId: heavy, mask: 0, cut: 0.05, rogueIdx: NO_ROGUE })
    expect(recordOf(region, light)).toBeUndefined()
  })

  test('a white dwarf inherits sysId and mask, with cut equal to engulfX of the death mass', () => {
    const seed = seedWithPlanets(2)
    const region = regionWith(seed)
    const star = addBornStar(region, 0, 0, 5)
    setRecord(region, star, { sysId: star, mask: 0b10, cut: 0, rogueIdx: NO_ROGUE })
    setFuel(region, star, 1)
    stepUntil(region, () => indexOfKind(region, Kind.WhiteDwarf) >= 0, 120)
    const wd = region.bodies.id[indexOfKind(region, Kind.WhiteDwarf)]
    const record = recordOf(region, wd)
    expect(record?.sysId).toBe(star)
    expect(record?.mask).toBe(0b10)
    expect(record?.cut).toBeCloseTo(engulfX(5), 9)
  })

  test('a neutron star or black hole death leaves no system and strips every surviving planet (cause supernova)', () => {
    for (const mass of [40, 70]) {
      const seed = seedWithPlanets(2)
      const region = regionWith(seed)
      const star = addBornStar(region, 0, 0, mass)
      const { planets } = systemOfStar(seed, star)
      setFuel(region, star, 1)
      const events = stepFor(region, 120)
      const remnantKind = mass < 60 ? Kind.NeutronStar : Kind.BlackHole
      expect(indexOfKind(region, remnantKind)).toBeGreaterThanOrEqual(0)
      expect(recordOf(region, star)).toBeUndefined()
      const stripped = events.filter((e): e is Extract<SimEvent, { type: 'planetStripped' }> => e.type === 'planetStripped')
      expect(stripped).toHaveLength(planets.length)
      expect(stripped.every((e) => e.cause === 'supernova' && e.sysId === star)).toBe(true)
      const spawned = stripped.filter((e) => e.rogueId !== null)
      expect(rogueIds(region)).toHaveLength(spawned.length)
      for (const event of spawned) {
        const record = recordOf(region, event.rogueId as number)
        expect(record?.sysId).toBe(star)
        expect(record?.rogueIdx).toBe(event.index)
      }
    }
  })
})

describe('planet systems: stripping', () => {
  test('a scripted close pass strips exactly the planets whose display radius exceeds the cutoff', () => {
    const seed = seedWithPlanets(2)
    const region = regionWith(seed)
    const host = addBornStar(region, 0, 0, 12)
    addPassiveStar(region, 1.5, 0, 0.125)
    stepFor(region, TICK_STEPS)
    const d = distance(region, host, host + 1)
    const cutoff = d * STRIP.k * Math.min(1.6, Math.max(0.6, Math.cbrt(12 / 0.125)))
    const { planets } = systemOfStar(seed, host)
    expect(recordOf(region, host)?.mask).toBe(maskOf(planets, (planet) => STRIP.scale * tearingX(planet.x) > cutoff))
  })

  test('the cutoff clamps the mass ratio to [0.6, 1.6]', () => {
    const seed = seedWithPlanets(3)
    const region = regionWith(seed)
    const host = addBornStar(region, 0, 0, 1)
    addPassiveStar(region, 0, 3, 5)
    stepFor(region, TICK_STEPS)
    const d = distance(region, host, host + 1)
    const cutoff = d * STRIP.k * 0.6
    const { planets } = systemOfStar(seed, host)
    expect(recordOf(region, host)?.mask).toBe(maskOf(planets, (planet) => STRIP.scale * tearingX(planet.x) > cutoff))
  })

  test('passers beyond the maximum range do not strip', () => {
    const seed = seedWithPlanets(2)
    const region = regionWith(seed)
    const host = addBornStar(region, 0, 0, 12)
    addPassiveStar(region, 0, STRIP.maxRange + 1, 12)
    stepFor(region, 40)
    expect(recordOf(region, host)?.mask).toBe(0)
  })

  test('the rogue cap limits spawns, counts cap hits and destroys the rest', () => {
    Object.assign(ROGUE, { maxActive: 2 })
    Object.assign(STRIP, { scale: 1000 })
    const seed = seedWithPlanets(3)
    const region = regionWith(seed)
    const host = addBornStar(region, 0, 0, 12)
    addPassiveStar(region, 1.5, 0, 1.5)
    stepFor(region, TICK_STEPS)
    const ledger = planetLedger(region)
    const stripped = ledger?.stripped.pass ?? 0
    expect(stripped).toBeGreaterThanOrEqual(3)
    expect(ledger?.rogueSpawned).toBe(2)
    expect(ledger?.capHits).toBe(stripped - 2)
    expect(ledger?.destroyed).toBe(stripped - 2)
    expect(rogueIds(region)).toHaveLength(2)
    expect(recordOf(region, host)).toBeDefined()
  })
})

describe('planet systems: rogue planets', () => {
  test('a rogue passes through dust and neither grows nor takes mass', () => {
    const region = regionWith(3)
    const rogue = region.addBody({ kind: Kind.Planet, x: 0, y: 0, mass: ROGUE.mass, radius: ROGUE.radius, flags: Flag.Rogue })
    const dust = region.addBody({ kind: Kind.Dust, x: 0, y: 0, mass: 2 })
    region.bodies.age[region.bodies.indexOf(dust)] = 10
    stepFor(region, 10)
    expect(region.bodies.indexOf(rogue)).toBeGreaterThanOrEqual(0)
    expect(region.bodies.indexOf(dust)).toBeGreaterThanOrEqual(0)
    expect(region.bodies.mass[region.bodies.indexOf(rogue)]).toBe(ROGUE.mass)
    expect(region.bodies.mass[region.bodies.indexOf(dust)]).toBe(2)
  })

  test('a star absorbs a rogue that enters its host contact zone', () => {
    const region = regionWith(5)
    const star = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 12 })
    const rogue = region.addBody({ kind: Kind.Planet, x: 0.2, y: 0, mass: ROGUE.mass, radius: ROGUE.radius, flags: Flag.Rogue })
    const events = stepFor(region, 1)
    expect(region.bodies.indexOf(rogue)).toBe(-1)
    expect(region.bodies.indexOf(star)).toBeGreaterThanOrEqual(0)
    expect(events).toContainEqual(expect.objectContaining({ type: 'rogueAbsorbed', rogueId: rogue, byId: star }))
    expect(planetLedger(region)?.rogueAbsorbed).toBe(1)
  })

  test('a rogue outside the host contact zone is not absorbed by a star', () => {
    const region = regionWith(5)
    region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 12 })
    const rogue = region.addBody({ kind: Kind.Planet, x: 2, y: 0, mass: ROGUE.mass, radius: ROGUE.radius, flags: Flag.Rogue })
    stepFor(region, 1)
    expect(region.bodies.indexOf(rogue)).toBeGreaterThanOrEqual(0)
  })
})

describe('planet systems: snapshots and frames', () => {
  let previousEnabled = false
  beforeEach(() => {
    previousEnabled = PLANET_SYSTEMS.enabled
    Object.assign(PLANET_SYSTEMS, { enabled: true })
  })
  afterEach(() => {
    Object.assign(PLANET_SYSTEMS, { enabled: previousEnabled })
  })

  test('snapshot then restore gives an identical continuation with the new component', () => {
    const seed = seedWithPlanets(2)
    const a = createGameRegion(seed)
    const host = addBornStar(a, 0, 0, 12)
    addPassiveStar(a, 1.5, 0, 1.5)
    stepFor(a, 4)
    const snap = a.snapshot()
    stepFor(a, 60)
    const endA = JSON.stringify(a.snapshot())

    const b = createGameRegion(seed)
    b.restore(snap)
    stepFor(b, 60)
    expect(JSON.stringify(b.snapshot())).toBe(endA)
    expect(recordOf(b, host)).toBeDefined()
  })

  test('the worker and the page derive the same system from the world seed and star id', () => {
    const seed = 777
    const host = new SimHost({ seed, budgetMs: Infinity })
    expect(host.region.seed).toBe(seed)
    const id = addBornStar(host.region, 0, 0, 12)
    expect(generateSystem(starSystemSeed(host.region.seed, id))).toEqual(systemOfStar(seed, id))
  })

  test('frame carries sysId, sysMask, sysCut and rogueIdx, and they are transferred', () => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity })
    host.speed = 0
    const id = addBornStar(host.region, 0, 0, 12)
    const dust = host.region.addBody({ kind: Kind.Dust, x: 500, y: 500, mass: 1 })
    setRecord(host.region, id, { sysId: id, mask: 0b101, cut: 0.25, rogueIdx: NO_ROGUE })
    const rogue = host.region.addBody({ kind: Kind.Planet, x: -500, y: -500, mass: 0, radius: ROGUE.radius, flags: Flag.Rogue })
    setRecord(host.region, rogue, { sysId: id, mask: 0, cut: 0, rogueIdx: 3 })
    const { frame } = host.tick(FRAME_MS)
    const at = (target: number): number => {
      for (let i = 0; i < frame.count; i++) {
        if (frame.id[i] === target) {
          return i
        }
      }
      return -1
    }
    const si = at(id)
    expect(frame.sysId[si]).toBe(id)
    expect(frame.sysMask[si]).toBe(0b101)
    expect(frame.sysCut[si]).toBeCloseTo(0.25, 6)
    expect(frame.rogueIdx[si]).toBe(NO_ROGUE)
    const di = at(dust)
    expect(frame.sysId[di]).toBe(-1)
    expect(frame.rogueIdx[di]).toBe(NO_ROGUE)
    const ri = at(rogue)
    expect(frame.sysId[ri]).toBe(id)
    expect(frame.rogueIdx[ri]).toBe(3)
    const buffers = frameTransferables(frame)
    expect(buffers).toContain(frame.sysId.buffer as ArrayBuffer)
    expect(buffers).toContain(frame.sysMask.buffer as ArrayBuffer)
    expect(buffers).toContain(frame.sysCut.buffer as ArrayBuffer)
    expect(buffers).toContain(frame.rogueIdx.buffer as ArrayBuffer)
  })

  test('recycled frames overwrite stale system columns', () => {
    const host = new SimHost({ seed: 1, budgetMs: Infinity })
    host.speed = 0
    const star = addBornStar(host.region, 0, 0, 12)
    host.region.addBody({ kind: Kind.Dust, x: 500, y: 500, mass: 1 })
    setRecord(host.region, star, { sysId: star, mask: 7, cut: 0.5, rogueIdx: NO_ROGUE })
    const first = host.tick(FRAME_MS).frame
    expect(first.sysId[0]).toBe(star)
    host.handle({ type: 'recycle', frame: first })
    host.region.removeBody(host.region.bodies.indexOf(star))
    const second = host.tick(FRAME_MS).frame
    expect(second).toBe(first)
    expect(second.count).toBe(1)
    expect(second.sysId[0]).toBe(-1)
    expect(second.sysMask[0]).toBe(0)
    expect(second.sysCut[0]).toBe(0)
    expect(second.rogueIdx[0]).toBe(NO_ROGUE)
  })

  test('retention counts surviving planets of old stars only', () => {
    const seed = seedWithPlanets(2)
    const region = regionWith(seed)
    const star = addBornStar(region, 0, 0, 12)
    region.bodies.age[region.bodies.indexOf(star)] = 400
    const { planets } = systemOfStar(seed, star)
    expect(planetRetention(region, 300)).toEqual({ stars: 1, median: 1 })
    setRecord(region, star, { sysId: star, mask: 1 << planets[0].index, cut: 0, rogueIdx: NO_ROGUE })
    expect(planetRetention(region, 300).median).toBeCloseTo((planets.length - 1) / planets.length, 9)
    expect(planetRetention(region, 500).stars).toBe(0)
  })
})

describe('planet systems: engulf helper', () => {
  test('engulfX scales with the square root of mass and is clamped', () => {
    expect(engulfX(12)).toBeCloseTo(0.4, 9)
    expect(engulfX(0)).toBe(0.1)
    expect(engulfX(1e6)).toBe(1.2)
    expect(engulfX(3)).toBeCloseTo(0.4 * Math.sqrt(3 / 12), 9)
  })

  test('giantEngulfX is zero at the giant threshold and reaches engulfX at fuel one', () => {
    expect(giantEngulfX(12, 0.9, 0.9)).toBe(0)
    expect(giantEngulfX(12, 1, 0.9)).toBeCloseTo(engulfX(12), 9)
    const mid = giantEngulfX(12, 0.95, 0.9)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(engulfX(12))
  })
})

describe('planet systems: disabled feature', () => {
  test('without the feature there are no records and no ledger', () => {
    const region = createGameRegion(4, { disable: ['planetSystems'] })
    const id = addBornStar(region, 0, 0, 12)
    expect(recordOf(region, id)).toBeUndefined()
    expect(planetLedger(region)).toBeNull()
  })
})

describe('planet systems: capture window and gravity mode', () => {
  test('a rogue is not captured by its origin host inside the self-capture window, but another star may capture it', () => {
    const region = regionWith(5)
    const origin = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 12 })
    const rogue = region.addBody({ kind: Kind.Planet, x: 0.2, y: 0, mass: ROGUE.mass, radius: ROGUE.radius, flags: Flag.Rogue })
    setRecord(region, rogue, { sysId: origin, mask: 0, cut: 0, rogueIdx: 2 })
    stepFor(region, 1)
    expect(region.bodies.indexOf(rogue)).toBeGreaterThanOrEqual(0)
    region.bodies.age[region.bodies.indexOf(rogue)] = ROGUE.selfCaptureWindow + 1
    stepFor(region, 1)
    expect(region.bodies.indexOf(rogue)).toBe(-1)
  })

  test('a star that is not the origin captures a fresh rogue inside its contact zone', () => {
    const region = regionWith(5)
    const star = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 12 })
    const rogue = region.addBody({ kind: Kind.Planet, x: 0.2, y: 0.1, mass: ROGUE.mass, radius: ROGUE.radius, flags: Flag.Rogue })
    setRecord(region, rogue, { sysId: 999, mask: 0, cut: 0, rogueIdx: 1 })
    stepFor(region, 1)
    expect(region.bodies.indexOf(rogue)).toBe(-1)
    expect(region.bodies.indexOf(star)).toBeGreaterThanOrEqual(0)
  })

  test('zero-mass bodies do not count toward the tree threshold', () => {
    const bodies = new Bodies(600)
    for (let i = 0; i < 10; i++) {
      bodies.add({ kind: Kind.Star, x: i * 10, y: 0, mass: 5 })
    }
    for (let i = 0; i < 600; i++) {
      bodies.add({ kind: Kind.Planet, x: i, y: 50, mass: 0, flags: Flag.Rogue })
    }
    const solver = new AutoGravity(TREE_THRESHOLD)
    solver.compute(bodies, GAME_SIM.G, GAME_SIM.softening)
    expect(solver.lastMode).toBe('direct')
  })

  test('the stripping reach is derived from the scale and capped at maxRange', () => {
    Object.assign(STRIP, { scale: 1e-6 })
    expect(stripReach()).toBeLessThan(STRIP.maxRange)
    Object.assign(STRIP, { scale: 1e6 })
    expect(stripReach()).toBe(STRIP.maxRange)
  })
})

describe('planet systems: released rogues and their remnant', () => {
  test('no rogue released at a supernova is absorbed by that remnant within 10 s, and it is kicked above escape', () => {
    const { region, death } = firstSupernovaWithRogues()
    const remnant = region.bodies.id[indexOfKind(region, Kind.NeutronStar)]
    const released = death
      .filter((e): e is Extract<SimEvent, { type: 'planetStripped' }> => e.type === 'planetStripped' && e.rogueId !== null)
      .map((e) => e.rogueId as number)
    expect(released.length).toBeGreaterThan(0)
    const startRadius = new Map<number, number>()
    const startIndex = region.bodies.indexOf(remnant)
    for (const id of released) {
      const index = region.bodies.indexOf(id)
      if (index >= 0) {
        startRadius.set(id, Math.hypot(region.bodies.x[index] - region.bodies.x[startIndex], region.bodies.y[index] - region.bodies.y[startIndex]))
      }
    }
    const window = Math.round(ROGUE.selfCaptureWindow / GAME_SIM.dt)
    const after = stepFor(region, window)
    const absorbedByRemnant = after.filter(
      (e) => e.type === 'rogueAbsorbed' && e.byId === remnant && released.includes(e.rogueId),
    )
    expect(absorbedByRemnant).toHaveLength(0)
    const remnantIndex = region.bodies.indexOf(remnant)
    for (const id of released) {
      const index = region.bodies.indexOf(id)
      if (index >= 0) {
        const r = Math.hypot(region.bodies.x[index] - region.bodies.x[remnantIndex], region.bodies.y[index] - region.bodies.y[remnantIndex])
        expect(r).toBeGreaterThan(startRadius.get(id) ?? Infinity)
      }
    }
  })
})

function firstSupernovaWithRogues(): { seed: number; region: Region; death: SimEvent[] } {
  for (let seed = 1; ; seed++) {
    const region = regionWith(seed)
    const star = addBornStar(region, 0, 0, 40)
    setFuel(region, star, 1)
    const death = stepUntil(region, () => indexOfKind(region, Kind.NeutronStar) >= 0, 120)
    if (death.some((e) => e.type === 'planetStripped' && e.rogueId !== null)) {
      return { seed, region, death }
    }
  }
}
