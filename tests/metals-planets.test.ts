import { describe, expect, test } from 'bun:test'
import { GAME_SIM, LIMITS } from '../src/config'
import { Region } from '../src/engine/region'
import { dustCapFeature, type DustCapState } from '../src/features/dustCap'
import { METALS, metalsFeature } from '../src/features/metals'
import { METALS_PLANETS_ID, noteStarBorn, planetSystemsFeature, recordOf, SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { setFuel } from '../src/features/stellarFuel'
import { configUniverseDefaults, optionsFromSearch } from '../src/save/boot'
import { universeKey } from '../src/save/format'
import { Kind } from '../src/sim/bodies'
import { bodyStateHash } from '../src/sim/stateHash'
import { barrenMask, formsWith, isGiant } from '../src/systems/formation'
import { firstRockyWorld } from '../src/systems/host'
import { slotStatus } from '../src/systems/lost'
import { systemOfStar } from '../src/systems/seed'
import { barrenLine } from '../src/ui/describeMetals'
import { FeedLog } from '../src/ui/feedLog'
import { MetalFirsts } from '../src/ui/metalFirsts'
import { allocateFrame, fillFrame } from '../src/worker/frameData'
import { createGameRegion, SimHost } from '../src/worker/simHost'

const TIMEOUT = 300_000
const SEED = 7

function records(region: Region): [number, SystemRecord][] {
  return [...region.component<SystemRecord>(SYSTEM_COMPONENT).entries()]
}

describe('formsWith, the metal rule for planet slots', () => {
  test('solar metals form every slot, no metals form none, and more metals never form fewer', () => {
    for (let sysId = 1; sysId <= 400; sysId++) {
      const planets = systemOfStar(SEED, sysId).planets
      expect(barrenMask(SEED, sysId, planets, 1)).toBe(0)
      expect(barrenMask(SEED, sysId, planets, 0)).toBe(planets.reduce((bits, p) => bits | (1 << p.index), 0) >>> 0)
      for (const planet of planets) {
        let formed = false
        for (const z of [0.001, 0.01, 0.03, 0.1, 0.3, 1]) {
          const now = formsWith(SEED, sysId, planet, z)
          expect(formed && !now).toBe(false)
          formed = now
        }
      }
    }
  })

  test('the Johnson & Li edge: a slot at 1 AU needs about 0.03 Z☉, every outer slot about 0.085', () => {
    let innerPoor = 0
    let innerRich = 0
    let outerPoor = 0
    for (let sysId = 1; sysId <= 2000; sysId++) {
      for (const planet of systemOfStar(SEED, sysId).planets) {
        if (isGiant(planet)) {
          continue
        }
        if (planet.x * 2.7 > 0.8 && planet.x * 2.7 < 1.25) {
          innerPoor += formsWith(SEED, sysId, planet, 0.01) ? 1 : 0
          innerRich += formsWith(SEED, sysId, planet, 0.1) ? 1 : 0
        }
        if (planet.x >= 1) {
          outerPoor += formsWith(SEED, sysId, planet, 0.04) ? 1 : 0
        }
      }
    }
    expect(innerPoor).toBe(0)
    expect(innerRich).toBeGreaterThan(0)
    expect(outerPoor).toBe(0)
  })
})

describe('the ?metals=planets switch', () => {
  test('it parses, implies the tracer, changes the universe key, and is off under cosmos=0', () => {
    const defaults = configUniverseDefaults()
    const planets = optionsFromSearch('?metals=planets', defaults)
    expect(planets.metals).toBe('planets')
    expect(universeKey(1, planets)).not.toBe(universeKey(1, optionsFromSearch('', defaults)))
    const on = createGameRegion(1, { metals: 'planets' })
    expect(on.featureState[METALS_PLANETS_ID]).toBe(true)
    expect(on.installed.includes('metals')).toBe(true)
    expect(Object.hasOwn(createGameRegion(1, {}).featureState, METALS_PLANETS_ID)).toBe(false)
    expect(Object.hasOwn(createGameRegion(1, { metals: 'planets', cosmos: false }).featureState, METALS_PLANETS_ID)).toBe(false)
  })

  test('early stars are born barren: the slots go to never and hidden, and the frame carries them', () => {
    const region = createGameRegion(1, { metals: 'planets' })
    region.enqueue({ type: 'bang' })
    const steps = Math.round(420 / GAME_SIM.dt)
    for (let s = 0; s < steps; s++) {
      region.step()
    }
    const born = records(region).filter(([, r]) => r.bornZ !== undefined)
    expect(born.length).toBeGreaterThan(10)
    expect(born.some(([, r]) => (r.barren ?? 0) !== 0)).toBe(true)
    for (const [, r] of born) {
      const barren = r.barren ?? 0
      expect(barren & ~(r.never ?? 0)).toBe(0)
      expect(barren & ~(r.hidden ?? 0)).toBe(0)
      expect(barrenMask(region.seed, r.sysId, systemOfStar(region.seed, r.sysId).planets, r.bornZ!)).toBe(barren)
    }
    const frame = allocateFrame(region.bodies.count)
    fillFrame(region, frame)
    let checked = 0
    for (let i = 0; i < frame.count; i++) {
      const r = recordOf(region, frame.id[i])
      if (r?.bornZ === undefined || frame.kind[i] !== Kind.Star) {
        continue
      }
      expect(frame.sysBarren[i]).toBe((r.barren ?? 0) & 0xff)
      expect(frame.z[i]).toBeCloseTo(r.bornZ, 5)
      for (const planet of systemOfStar(region.seed, r.sysId).planets) {
        const barrenSlot = ((r.barren ?? 0) >>> planet.index) & 1
        if (barrenSlot === 1) {
          expect(slotStatus(planet, frame.sysMask[i], frame.sysCut[i], frame.sysForming[i])).toBe('never')
        }
      }
      checked++
    }
    expect(checked).toBeGreaterThan(0)
  }, TIMEOUT)

  test('with the switch off no record gains bornZ or barren', () => {
    const region = createGameRegion(1, {})
    region.enqueue({ type: 'bang' })
    for (let s = 0; s < Math.round(420 / GAME_SIM.dt); s++) {
      region.step()
    }
    expect(records(region).length).toBeGreaterThan(10)
    expect(records(region).every(([, r]) => r.bornZ === undefined && r.barren === undefined)).toBe(true)
  }, TIMEOUT)

  test('save and resume under ?metals=planets keep bornZ, barren and the body state', () => {
    const live = new SimHost({ seed: 2, threads: 0, metals: 'planets' })
    live.handle({ type: 'command', command: { type: 'bang' } })
    while (live.region.steps < 12_000) {
      live.region.step()
    }
    const save = structuredClone(live.takeSave(0))
    const resumed = new SimHost({ seed: 2, threads: 0, metals: 'planets', resume: { snapshot: save.snapshot, host: save.host } })
    expect(records(resumed.region)).toEqual(records(live.region))
    expect(records(live.region).some(([, r]) => (r.barren ?? 0) !== 0)).toBe(true)
    while (live.region.steps < 13_200) {
      live.region.step()
    }
    while (resumed.region.steps < 13_200) {
      resumed.region.step()
    }
    expect(bodyStateHash(resumed.region.bodies)).toBe(bodyStateHash(live.region.bodies))
    expect(records(resumed.region)).toEqual(records(live.region))
  }, TIMEOUT)

  test('a white dwarf heir keeps its star\'s bornZ and barren', () => {
    const region = new Region(SEED, GAME_SIM).install(dustCapFeature).install(stellarEvolutionFeature).install(planetSystemsFeature).install(metalsFeature)
    region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: LIMITS.maxDust, collisions: 0 })).cap = 1000
    region.featureState[METALS_PLANETS_ID] = true
    const id = region.addBody({ kind: Kind.Star, x: 0, y: 0, vx: 0, vy: 0, mass: 12 })
    region.bodies.metal[region.bodies.indexOf(id)] = 0.002 * 12 * METALS.solar
    noteStarBorn(region, id)
    const born = recordOf(region, id)!
    expect(born.bornZ).toBeCloseTo(0.002, 9)
    expect(born.mask).toBe(0)
    expect(born.never).toBe(born.barren)
    expect(born.barren ?? 0).not.toBe(0)
    setFuel(region, id, 0.999)
    let heir = -1
    region.events.on('starDied', (event) => {
      heir = event.remnantId ?? -1
    })
    while (heir < 0 && region.time < 120) {
      region.step()
    }
    expect(heir).toBeGreaterThan(0)
    const record = recordOf(region, heir)
    expect(record?.bornZ).toBe(born.bornZ)
    expect(record?.barren).toBe(born.barren)
  }, 60_000)
})

describe('the page side of barren systems', () => {
  const planets = [
    { index: 0, composition: 'rocky' as const },
    { index: 1, composition: 'icy' as const },
    { index: 2, composition: 'gasGiant' as const },
  ]

  test('the card line', () => {
    expect(barrenLine(0.025, planets, 0b011)).toBe('No rocky worlds · too few metals at birth')
    expect(barrenLine(0, planets, 0b111)).toBe('No planets formed · no metals at birth')
    expect(barrenLine(0.5, planets, 0b100)).toBe('1 giant never formed · too few metals at birth')
    expect(barrenLine(0.06, planets, 0b001)).toBe('1 world never formed · too few metals at birth')
    expect(barrenLine(0.06, [...planets, { index: 3, composition: 'rocky' as const }], 0b1001)).toBe('2 worlds never formed · too few metals at birth')
    expect(barrenLine(0.5, planets, 0)).toBeUndefined()
  })

  test('the first rocky world reaches the Story only under the switch, and a never-formed rocky slot does not count', () => {
    let sysId = 1
    let rocky = -1
    for (; sysId < 500; sysId++) {
      rocky = systemOfStar(SEED, sysId).planets.findIndex((p) => p.composition === 'rocky')
      if (rocky >= 0) {
        break
      }
    }
    const spec = systemOfStar(SEED, sysId)
    const rockyBits = spec.planets.reduce((bits, p) => (p.composition === 'rocky' ? bits | (1 << p.index) : bits), 0)
    const frame = (never: number) => ({ time: 50, count: 1, id: new Uint32Array([sysId]), kind: new Uint8Array([Kind.Star]), sysId: new Int32Array([sysId]), sysMask: new Uint32Array([0]), sysCut: new Float32Array([0]), sysForming: new Uint16Array([never << 8]), x: new Float64Array([0]), y: new Float64Array([0]), z: new Float32Array([0.5]) })
    expect(firstRockyWorld(frame(rockyBits), SEED)).toBeNull()
    expect(firstRockyWorld(frame(0), SEED)?.planetIndex).toBe(spec.planets[rocky].index)
    const world = { designation: (id: number) => `Star ${id}`, planetName: (id: number, k: number) => `World ${id}-${k}` }
    const off = new FeedLog()
    expect(new MetalFirsts(off).observe(frame(0), 0, world, null)).toBe(false)
    const on = new FeedLog()
    expect(new MetalFirsts(on).observe(frame(0), 0, world, SEED)).toBe(true)
    const entry = on.entries.find((e) => e.pin === 'rockyWorld')
    expect(entry?.pinned).toBe(true)
    expect(entry?.text).toBe(`The first rocky world · World ${sysId}-${spec.planets[rocky].index}`)
  })
})
