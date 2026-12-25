import { describe, expect, test } from 'bun:test'
import { BINARY, GAME_SIM, MOONS, ROGUE, STRIP } from '../src/config'
import { rareLookOf } from '../src/app/rare/rareLooks'
import { RARE_KINDS } from '../src/app/rare/rareKinds'
import { originSpecOf } from '../src/app/originSpec'
import { WorldLookup, type WorldLookupDeps } from '../src/app/worldLookup'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { attachPair, BINARY_COMPONENT, binariesFeature, type PairRecord } from '../src/features/binaries'
import { noteRemnantExplosion, noteStarDeath, noteStarStarMerger, planetSystemsFeature, recordOf, SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { tearingX } from '../src/features/planetSystems/strip'
import { releaseAll } from '../src/features/planetSystems/release'
import { captureHost } from '../src/features/planetSystems/record'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { setFuel } from '../src/features/stellarFuel'
import { frameZoomFor } from '../src/render/camera'
import { Flag, Kind, radiusFor } from '../src/sim/bodies'
import { bodyStateHash } from '../src/sim/stateHash'
import { pairOf } from '../src/systems/binary'
import { effectiveSpec } from '../src/systems/bombardment'
import { SNOW_X } from '../src/systems/moons.constants'
import { contactDepth, contactPlan, contactSeparation } from '../src/systems/contact'
import { barrenMask, clampCeiling, formsWith, metalsBlock, planetCeiling, wideForms } from '../src/systems/formation'
import { generateSystem } from '../src/systems/generate'
import { withoutLostWide } from '../src/systems/framedSpec'
import { moonFacts } from '../src/systems/moons'
import { systemReachWorld } from '../src/systems/reach'
import { systemOfStar } from '../src/systems/seed'
import { allocateFrame, fillFrame, nextPowerOfTwo } from '../src/worker/frameData'
import type { PlanetSpec, SystemSpec } from '../src/systems/types'
import { barrenLine } from '../src/ui/describeMetals'
import type { FrameData } from '../src/worker/protocol'
import { createGameRegion, SimHost } from '../src/worker/simHost'

const SPECS = Array.from({ length: 6000 }, (_, i) => generateSystem(i + 1))
const SEED = 7
const SUN = 12

function wideOf(spec: SystemSpec): PlanetSpec | undefined {
  return spec.planets.find((p) => p.wide === true)
}

describe('the moon limit', () => {
  test('no moon holds more than a tenth of its planet, and the limit bites on light worlds', () => {
    let atLimit = 0
    for (const spec of SPECS) {
      for (const planet of spec.planets) {
        const density = planet.x >= SNOW_X ? MOONS.icyDensity : MOONS.rockyDensity
        for (const moon of planet.moons) {
          const share = (density * moon.radiusEarth ** 3) / planet.massEarth
          expect(share).toBeLessThanOrEqual(0.1 + 1e-9)
          atLimit += share > 0.0999 ? 1 : 0
        }
      }
    }
    expect(atLimit).toBeGreaterThan(100)
  })
})

describe('the wide giant', () => {
  test('one slot past the chain and its comet belt, on about one system in eight', () => {
    let wide = 0
    for (const spec of SPECS) {
      const found = wideOf(spec)
      if (found === undefined) {
        continue
      }
      wide++
      expect(found.index).toBe(spec.planets.length - 1)
      expect(spec.planets.length).toBeLessThanOrEqual(8)
      expect(found.composition).toBe('gasGiant')
      expect(found.x).toBeGreaterThanOrEqual(8)
      expect(found.x).toBeLessThanOrEqual(20)
      for (const belt of spec.belts) {
        expect(found.x * (1 - found.e)).toBeGreaterThan(belt.x1)
      }
    }
    expect(wide / SPECS.length).toBeGreaterThan(0.08)
    expect(wide / SPECS.length).toBeLessThan(0.125)
  })

  test('always forms round a heavy star, one time in four round a Sun-like one, never round a light one', () => {
    const count = (mass: number): number => Array.from({ length: 6000 }, (_, i) => i).filter((id) => wideForms(SEED, id, mass)).length
    expect(count(1.5 * SUN)).toBe(6000)
    expect(count(SUN)).toBeGreaterThan(1350)
    expect(count(SUN)).toBeLessThan(1650)
    expect(count(0.7 * SUN)).toBe(0)
  })

  test('any metals will make it, none will not', () => {
    const planet = { index: 3, composition: 'gasGiant' as const, x: 20, wide: true, massEarth: 1000 }
    for (let sysId = 1; sysId < 200; sysId++) {
      expect(formsWith(SEED, sysId, planet, 0.001, 2 * SUN)).toBe(true)
      expect(formsWith(SEED, sysId, planet, 0, 2 * SUN)).toBe(false)
    }
  })

  test('a view fits its orbit, and drops it once it is gone', () => {
    const spec = SPECS.find((s) => wideOf(s) !== undefined && s.planets.length > 2)!
    const found = wideOf(spec)!
    const span = 400
    expect(frameZoomFor(spec, systemReachWorld(spec), span) * systemReachWorld(spec)).toBeLessThan(span / 2)
    expect(withoutLostWide(spec, 0, 0, 0)).toBe(spec)
    const gone = withoutLostWide(spec, 1 << found.index, 0, 0)
    expect(gone.planets).toEqual(spec.planets.slice(0, -1))
    expect(withoutLostWide(spec, 0, 0, 1 << (8 + found.index)).planets.length).toBe(spec.planets.length - 1)
    expect(withoutLostWide(spec, 0, 0, 1 << found.index)).toBe(spec)
  })

  test('the card never counts it as a world that is missing', () => {
    const planets = [
      { index: 0, composition: 'rocky' as const },
      { index: 1, composition: 'gasGiant' as const, wide: true },
    ]
    expect(barrenLine(0.5, planets, 0b10, () => true)).toBeUndefined()
    expect(barrenLine(0, planets, 0b11, () => true)).toBe('No planets formed · no metals at birth')
  })
})

describe('the tearing distance', () => {
  test('is the orbit itself inside an ordinary system, then grows far slower and never falls', () => {
    for (const x of [0.02, 0.5, 1, STRIP.edgeX]) {
      expect(tearingX(x)).toBe(x)
    }
    expect(tearingX(STRIP.edgeX * 1.000001)).toBeCloseTo(STRIP.edgeX, 5)
    for (let x = STRIP.edgeX; x < 60; x *= 1.1) {
      expect(tearingX(x * 1.1)).toBeGreaterThan(tearingX(x))
      expect(tearingX(x)).toBeLessThanOrEqual(x)
    }
    expect(tearingX(35)).toBeLessThan(1.6 * STRIP.edgeX)
  })
})

describe('the host limit', () => {
  const giant = (massEarth: number) => ({ index: 0, composition: 'gasGiant' as const, x: 2, massEarth })
  const host = 0.8 * SUN

  test('a hundredth of the host: a little over is cut down, far over never forms', () => {
    const ceiling = planetCeiling(host)
    expect(ceiling).toBeCloseTo(2663.6, 0)
    expect(formsWith(SEED, 1, giant(1.4 * ceiling), 3, host)).toBe(true)
    expect(formsWith(SEED, 1, giant(1.6 * ceiling), 3, host)).toBe(false)
    expect(clampCeiling([giant(1.4 * ceiling)], 0, host)).toBe(ceiling)
    expect(clampCeiling([giant(1.4 * ceiling)], 1, host)).toBeUndefined()
    expect(clampCeiling([giant(0.9 * ceiling)], 0, host)).toBeUndefined()
  })

  test('the metals are to blame only where they alone would stop a slot', () => {
    const big = { index: 0, composition: 'subNeptune' as const, x: 0.3, massEarth: 5 }
    expect(metalsBlock(SEED, 1, big, 3)).toBe(false)
    expect(metalsBlock(SEED, 1, big, 0.001)).toBe(true)
    expect(metalsBlock(SEED, 1, giant(1.6 * planetCeiling(host)), 3)).toBe(false)
  })

  test('the card and the picture of a torn-away giant read it at the ceiling its own row carries', () => {
    const spec = SPECS.find((s) => s.planets.some((p) => p.composition === 'gasGiant' && p.massEarth > 2000))!
    const planet = spec.planets.find((p) => p.composition === 'gasGiant' && p.massEarth > 2000)!
    const frame = { id: [5], count: 1, kind: [Kind.Planet], flags: [Flag.Rogue], sysId: [9], rogueIdx: [planet.index], sysCeiling: [2000], x: [0], y: [0] } as unknown as FrameData
    const lookup = new WorldLookup({ seed: SEED, client: { latest: frame }, naming: { hostSpecOf: () => spec } } as unknown as WorldLookupDeps)
    expect(originSpecOf(lookup, frame, 0).planets[planet.index].massEarth).toBe(2000)
    expect(lookup.hostSpecOf(9).planets[planet.index].massEarth).toBe(planet.massEarth)
    const lost = RARE_KINDS.find((entry) => entry.of === 'lost')!
    const look = rareLookOf(SEED, frame, lookup, lost.kind, { id: 5, planet: null, sun: null, x: 0, y: 0 }, 0)
    expect(look !== null && 'world' in look ? look.world?.planet.massEarth : undefined).toBe(2000)
  })

  test('no envelope planet round a brown dwarf', () => {
    expect(formsWith(SEED, 1, giant(100), 3, 0.8)).toBe(false)
    expect(formsWith(SEED, 1, { index: 0, composition: 'subNeptune', x: 0.3, massEarth: 5 }, 3, 0.8)).toBe(false)
    expect(barrenMask(SEED, 1, [{ index: 0, composition: 'rocky', x: 0.3 }], 3, 0.8)).toBe(0)
  })

  test('the clamped planet reads at the ceiling, its moons keeping their heat', () => {
    const spec = SPECS.find((s) => s.planets.some((p) => p.composition === 'gasGiant' && p.massEarth > 2000 && p.moons.length > 0))!
    const planet = spec.planets.find((p) => p.composition === 'gasGiant' && p.massEarth > 2000 && p.moons.length > 0)!
    const read = effectiveSpec(spec, 0, 0, 2000).planets[planet.index]
    expect(read.massEarth).toBe(2000)
    expect(read.madeMass).toBe(planet.massEarth)
    expect(moonFacts(1, read, read.moons[0], 0)).toEqual(moonFacts(1, planet, planet.moons[0], 0))
    expect(effectiveSpec(spec, 0, 0, 0)).toBe(spec)
  })

  test('stars born in the game keep the rules, and a torn-away giant keeps its ceiling', () => {
    const region = createGameRegion(1, {})
    region.enqueue({ type: 'bang' })
    for (let s = 0; s < Math.round(420 / GAME_SIM.dt); s++) {
      region.step()
    }
    const records = [...region.component<SystemRecord>(SYSTEM_COMPONENT).entries()]
    let wideNever = 0
    for (const [, r] of records) {
      const found = wideOf(systemOfStar(region.seed, r.sysId))
      wideNever += found !== undefined && r.bornZ !== undefined && (((r.never ?? 0) >>> found.index) & 1) !== 0 ? 1 : 0
    }
    expect(wideNever).toBeGreaterThan(0)

    const [id, record] = records.find(([at, r]) => region.bodies.indexOf(at) >= 0 && r.bornZ !== undefined && systemOfStar(region.seed, r.sysId).planets.length > 0 && (r.hidden ?? 0) === 0)!
    region.component<SystemRecord>(SYSTEM_COMPONENT).set(id, { ...record, bornAt: -1000, ceiling: 1234 })
    const host = captureHost(region, region.bodies.indexOf(id))
    releaseAll(region, host, 'pass', 1, null)
    const rogues = [...region.component<SystemRecord>(SYSTEM_COMPONENT).entries()].filter(([, r]) => r.sysId === record.sysId && r.rogueIdx !== 255)
    expect(rogues.length).toBeGreaterThan(0)
    expect(rogues.every(([, r]) => r.ceiling === 1234)).toBe(true)
    expect(rogues.every(([, r]) => r.originBornAt === -1000 && r.bornAt === undefined)).toBe(true)
    const frame = allocateFrame(nextPowerOfTwo(region.bodies.count))
    fillFrame(region, frame)
    expect(rogues.every(([at]) => frame.sysBornAt[region.bodies.indexOf(at)] === -1000)).toBe(true)
    expect(host.originMass).toBe(host.mass)
    expect(host.mass).toBeGreaterThan(0)
    expect(rogues.every(([at, r]) => r.originMass === host.originMass && frame.originMass[region.bodies.indexOf(at)] === Math.fround(host.originMass))).toBe(true)
  }, 300_000)
})

describe('the mass a torn-away giant keeps', () => {
  const MASS = 40

  function home(): { region: Region; index: number } {
    const region = createGameRegion(1, {})
    const found = Array.from({ length: 6000 }, (_, i) => i + 1).find((id) => systemOfStar(region.seed, id).planets.length >= 6)!
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 0, vy: 0, mass: MASS })
    region.component<SystemRecord>(SYSTEM_COMPONENT).set(id, { sysId: found, mask: 0, cut: 0, rogueIdx: 255 })
    return { region, index: region.bodies.indexOf(id) }
  }

  const keptBy = (region: Region): (number | undefined)[] => [...region.component<SystemRecord>(SYSTEM_COMPONENT).entries()].filter(([, r]) => r.rogueIdx !== 255).map(([, r]) => r.originMass)

  function expectKept(region: Region, mass: number): void {
    const kept = keptBy(region)
    expect(kept.length).toBeGreaterThan(0)
    expect(kept.every((held) => held === mass)).toBe(true)
  }

  test('torn by a passing star: the star as it stood', () => {
    const { region } = home()
    region.addBody({ kind: Kind.Star, x: 0.4, y: 0, vx: 0, vy: 30, mass: MASS })
    for (let s = 0; s < 90 && keptBy(region).length === 0; s++) {
      region.step()
    }
    expectKept(region, MASS)
  })

  test('freed by a supernova: the star before its end, not what is left of it', () => {
    const { region, index } = home()
    const dying = captureHost(region, index)
    region.removeBody(index)
    const remnant = region.addBody({ kind: Kind.NeutronStar, x: 0, y: 0, vx: 0, vy: 0, mass: 1.4 })
    noteStarDeath(region, dying, remnant, Kind.NeutronStar)
    expectKept(region, MASS)
  })

  test('freed as a white dwarf blows up: the star it was', () => {
    const { region, index } = home()
    region.bodies.kind[index] = Kind.WhiteDwarf
    region.bodies.progenitor[index] = MASS
    region.bodies.mass[index] = 16
    noteRemnantExplosion(region, captureHost(region, index))
    expectKept(region, MASS)
  })

  test('freed by a merger: its own star, not the merged one', () => {
    const { region, index } = home()
    const other = region.bodies.indexOf(region.addBody({ kind: Kind.Star, x: 0.01, y: 0, vx: 0, vy: 0, mass: 2 * MASS }))
    const light = captureHost(region, index)
    const heavy = captureHost(region, other)
    region.removeBody(Math.max(index, other))
    region.removeBody(Math.min(index, other))
    const remnant = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 0, vy: 0, mass: 3 * MASS })
    noteStarStarMerger(region, heavy, light, remnant, Kind.Star)
    expectKept(region, MASS)
  })
})

describe('a giant loosed from a wide orbit', () => {
  function meets(kind: typeof Kind.Star | typeof Kind.BlackHole, wide: boolean): (age: number) => boolean {
    const region = new Region(1, GAME_SIM).install(collisionsFeature).install(dustCapFeature).install(accretionFeature).install(stellarEvolutionFeature).install(planetSystemsFeature)
    const found = Array.from({ length: 6000 }, (_, i) => i + 1).find((id) => wideOf(systemOfStar(region.seed, id)) !== undefined && systemOfStar(region.seed, id).planets.length > 1)!
    region.addBody({ kind, x: 0, y: 0, mass: 60 })
    const id = region.addBody({ kind: Kind.Planet, x: 0.01, y: 0, mass: ROGUE.mass, radius: ROGUE.radius, flags: Flag.Rogue })
    region.component<SystemRecord>(SYSTEM_COMPONENT).set(id, { sysId: found, mask: 0, cut: 0, rogueIdx: wide ? systemOfStar(region.seed, found).planets.length - 1 : 0 })
    return (age) => {
      region.bodies.age[region.bodies.indexOf(id)] = age
      region.step()
      return region.bodies.indexOf(id) >= 0
    }
  }

  test('neither a star nor a black hole catches it until its shelter ends', () => {
    for (const kind of [Kind.Star, Kind.BlackHole] as const) {
      const left = meets(kind, true)
      expect(left(0)).toBe(true)
      expect(left(ROGUE.wideShelter - 1)).toBe(true)
      expect(left(ROGUE.wideShelter)).toBe(false)
    }
  })

  test('any other loose planet is caught at once', () => {
    for (const kind of [Kind.Star, Kind.BlackHole] as const) {
      expect(meets(kind, false)(ROGUE.selfCaptureWindow)).toBe(false)
    }
  })
})

describe('contact pairs', () => {
  const a0 = BINARY.separation.close.min
  const total = 1.8 * SUN

  test('some of the tightest light pairs, and none other', () => {
    const planned = Array.from({ length: 4000 }, (_, id) => contactPlan(SEED, id, a0, total)).filter((plan) => plan !== null)
    expect(planned.length).toBeGreaterThan(1050)
    expect(planned.length).toBeLessThan(1350)
    for (const plan of planned) {
      expect(plan.after).toBeGreaterThanOrEqual(360)
      expect(plan.after).toBeLessThanOrEqual(720)
    }
    for (let id = 0; id < 200; id++) {
      expect(contactPlan(SEED, id, 0.03, total)).toBeNull()
      expect(contactPlan(SEED, id, a0, 2.6 * SUN)).toBeNull()
    }
  })

  test('the separation comes from both radii, and reads back as a depth', () => {
    const sep = contactSeparation(1.2 * SUN, 0.6 * SUN, 0.1)
    expect(sep).toBeGreaterThan(0.002)
    expect(sep).toBeLessThan(0.004)
    expect(contactSeparation(0.6 * SUN, 0.3 * SUN, 0.1)).toBeLessThan(sep)
    expect(contactDepth({ stage: 'pair', mA: 1.2 * SUN, mB: 0.6 * SUN, sep })).toBeCloseTo(0.1, 6)
    expect(contactDepth({ stage: 'accreting', mA: 1.2 * SUN, mB: 0.6 * SUN, sep })).toBeNull()
    expect(contactDepth({ stage: 'pair', mA: 20 * SUN, mB: 10 * SUN, sep: a0 })).toBeNull()
    for (const stage of ['pair', 'commonEnvelope'] as const) {
      expect(contactDepth({ stage, mA: 40 * SUN, mB: 40 * SUN, sep: Math.fround(a0) })).toBeNull()
    }
  })

  test('the pair spirals in at its time and the common envelope never throws it apart', () => {
    const region = new Region(SEED, GAME_SIM).install(dustCapFeature).install(planetSystemsFeature).install(stellarEvolutionFeature).install(binariesFeature)
    const mass = total
    let id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 0, vy: 0, mass, radius: radiusFor(Kind.Star, mass) })
    while (contactPlan(SEED, id, a0, mass) === null) {
      id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 0, vy: 0, mass, radius: radiusFor(Kind.Star, mass) })
    }
    const plan = contactPlan(SEED, id, a0, mass)!
    attachPair(region, id, { regime: 'close', a0, e: 0, mA: 1.2 * SUN, mB: 0.6 * SUN })
    const record = () => region.component<PairRecord>(BINARY_COMPONENT).get(id)!
    region.component<SystemRecord>(SYSTEM_COMPONENT).set(id, { sysId: id, mask: 0, cut: 0, rogueIdx: 255, bornAt: -plan.after + 2 })
    for (let s = 0; s < Math.round(1 / GAME_SIM.dt); s++) {
      region.step()
    }
    expect(record().a).toBe(a0)
    for (let s = 0; s < Math.round(2 / GAME_SIM.dt); s++) {
      region.step()
    }
    const met = record().a
    expect(met).toBeCloseTo(contactSeparation(1.2 * SUN, 0.6 * SUN, plan.depth), 8)
    expect(recordOf(region, id)).toBeDefined()
    setFuel(region, id, 0.99)
    for (let s = 0; s < Math.round(1 / GAME_SIM.dt); s++) {
      region.step()
    }
    expect(record().stage).toBe('commonEnvelope')
    expect(record().a).toBeLessThanOrEqual(met)
  })
})

describe('a save', () => {
  test('resumes exactly with a wide giant held and a pair touching', () => {
    const a0 = BINARY.separation.close.min
    const host = new SimHost({ seed: SEED, threads: 0 })
    const { region } = host
    let place = 0
    const star = (mass: number): number => region.addBody({ kind: Kind.Star, x: 4000 * place++, y: 0, vx: 0, vy: 0, mass, radius: radiusFor(Kind.Star, mass) })
    const record = (id: number, sysId: number, bornAt: number): void => {
      region.component<SystemRecord>(SYSTEM_COMPONENT).set(id, { sysId, mask: 0, cut: 0, rogueIdx: 255, bornAt })
    }
    let heavy = star(2 * SUN)
    while (pairOf(SEED, heavy, 2 * SUN).binary) {
      heavy = star(2 * SUN)
    }
    let sysId = 1
    while (wideOf(systemOfStar(SEED, sysId)) === undefined) {
      sysId++
    }
    record(heavy, sysId, -100)
    let light = star(1.8 * SUN)
    while (contactPlan(SEED, light, a0, 1.8 * SUN) === null) {
      light = star(1.8 * SUN)
    }
    const plan = contactPlan(SEED, light, a0, 1.8 * SUN)!
    attachPair(region, light, { regime: 'close', a0, e: 0, mA: 1.2 * SUN, mB: 0.6 * SUN })
    record(light, light, -plan.after + 1)
    const run = (at: SimHost, seconds: number): void => {
      for (let s = 0; s < Math.round(seconds / GAME_SIM.dt); s++) {
        at.region.step()
      }
    }
    const read = (at: SimHost) => ({
      bodies: bodyStateHash(at.region.bodies),
      wide: recordOf(at.region, heavy),
      pair: at.region.component<PairRecord>(BINARY_COMPONENT).get(light),
    })
    run(host, 3)
    const held = read(host)
    expect((((held.wide!.mask | (held.wide!.never ?? 0)) >>> wideOf(systemOfStar(SEED, sysId))!.index) & 1)).toBe(0)
    expect(held.pair!.a).toBeCloseTo(contactSeparation(1.2 * SUN, 0.6 * SUN, plan.depth), 8)
    const save = host.takeSave(0)
    const resumed = new SimHost({ seed: SEED, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
    expect(read(resumed)).toEqual(read(host))
    run(host, 5)
    run(resumed, 5)
    expect(read(resumed)).toEqual(read(host))
  }, 120_000)
})
