import { afterEach, describe, expect, test } from 'bun:test'
import { GAME_SIM, STRIP } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature, ignite } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { formingBits, hideOrbits, isForming, NO_ROGUE, PLANETS_FORMING_ID, planetSystemsFeature, recordOf, retireSystem, SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { setFuel } from '../src/features/stellarFuel'
import { Kind } from '../src/sim/bodies'
import { universeKey, type UniverseOptions } from '../src/save/format'
import { optionsFromSearch, configUniverseDefaults } from '../src/save/boot'
import { FORMATION_MAX, formsAt, GIANT_WINDOW, ROCKY_WINDOW, isGiant } from '../src/systems/formation'
import { systemOfStar } from '../src/systems/seed'
import { allocateFrame, fillFrame } from '../src/worker/frameData'
import { frameTransferables } from '../src/worker/protocol'

const ORIGINAL_SCALE = STRIP.scale

afterEach(() => {
  Object.assign(STRIP, { scale: ORIGINAL_SCALE })
})

function regionWith(seed: number, forming: boolean): Region {
  const region = new Region(seed, GAME_SIM).install(collisionsFeature).install(dustCapFeature).install(accretionFeature).install(stellarEvolutionFeature).install(planetSystemsFeature)
  if (forming) {
    region.state(PLANETS_FORMING_ID, () => true)
  }
  return region
}

function addBornStar(region: Region, x: number, y: number, mass: number): number {
  const id = region.addBody({ kind: Kind.Dust, x, y, mass })
  ignite(region, region.bodies.indexOf(id), 'pairs')
  return id
}

function seedWithPlanets(min: number): number {
  for (let seed = 1; ; seed++) {
    if (systemOfStar(seed, 1).planets.length >= min) {
      return seed
    }
  }
}

function setRecord(region: Region, id: number, record: SystemRecord): void {
  region.component<SystemRecord>(SYSTEM_COMPONENT).set(id, record)
}

function stepFor(region: Region, steps: number): void {
  for (let s = 0; s < steps; s++) {
    region.step()
    region.events.drain()
  }
}

describe('formsAt', () => {
  test('giants draw in 0.36 to 3.6 game seconds and every other world in 3.6 to 36', () => {
    let giants = 0
    let rocky = 0
    for (let sys = 1; sys <= 300; sys++) {
      for (const planet of systemOfStar(5, sys).planets) {
        const delay = formsAt(5, sys, planet)
        if (isGiant(planet)) {
          giants++
          expect(delay).toBeGreaterThanOrEqual(GIANT_WINDOW[0])
          expect(delay).toBeLessThanOrEqual(GIANT_WINDOW[1])
        } else {
          rocky++
          expect(delay).toBeGreaterThanOrEqual(ROCKY_WINDOW[0])
          expect(delay).toBeLessThanOrEqual(ROCKY_WINDOW[1])
        }
      }
    }
    expect(giants).toBeGreaterThan(50)
    expect(rocky).toBeGreaterThan(50)
    expect(FORMATION_MAX).toBe(36)
  })

  test('is a pure function of the seed, the system and the slot', () => {
    const planet = systemOfStar(5, 9).planets[0]
    expect(formsAt(5, 9, planet)).toBe(formsAt(5, 9, planet))
    expect(formsAt(6, 9, planet)).not.toBe(formsAt(5, 9, planet))
    expect(formsAt(5, 10, planet)).not.toBe(formsAt(5, 9, planet))
  })

  test('draws spread across each window rather than piling up at one end', () => {
    const delays: number[] = []
    for (let sys = 1; sys <= 400; sys++) {
      for (const planet of systemOfStar(3, sys).planets) {
        if (!isGiant(planet)) {
          delays.push(Math.log(formsAt(3, sys, planet) / ROCKY_WINDOW[0]) / Math.log(ROCKY_WINDOW[1] / ROCKY_WINDOW[0]))
        }
      }
    }
    const mean = delays.reduce((a, b) => a + b, 0) / delays.length
    expect(mean).toBeGreaterThan(0.4)
    expect(mean).toBeLessThan(0.6)
  })
})

describe('the planets switch in the sim', () => {
  test('switch off: no bornAt on the record and every frame bit is 0', () => {
    const region = regionWith(seedWithPlanets(3), false)
    const id = addBornStar(region, 0, 0, 12)
    expect(recordOf(region, id)).toEqual({ sysId: id, mask: 0, cut: 0, rogueIdx: NO_ROGUE })
    expect(Object.hasOwn(recordOf(region, id) as object, 'bornAt')).toBe(false)
    const frame = allocateFrame(16)
    fillFrame(region, frame)
    expect(Array.from(frame.sysForming.subarray(0, frame.count)).every((bit) => bit === 0)).toBe(true)
  })

  test('switch on: bornAt is the region time and the frame holds a bit per forming slot', () => {
    const seed = seedWithPlanets(3)
    const region = regionWith(seed, true)
    stepFor(region, 5)
    const id = addBornStar(region, 0, 0, 12)
    const record = recordOf(region, id) as SystemRecord
    expect(record.bornAt).toBe(region.time)
    const { planets } = systemOfStar(seed, id)
    const expected = planets.reduce((bits, planet) => bits | (1 << planet.index), 0)
    expect(formingBits(region, record)).toBe(expected)
    const frame = allocateFrame(16)
    fillFrame(region, frame)
    expect(frame.sysForming[region.bodies.indexOf(id)]).toBe(expected)
  })

  test('a slot leaves the forming bits at its own time, and the column is 0 past the longest window', () => {
    const seed = seedWithPlanets(3)
    const region = regionWith(seed, true)
    const id = addBornStar(region, 0, 0, 12)
    const record = recordOf(region, id) as SystemRecord
    const { planets } = systemOfStar(seed, id)
    const born = record.bornAt as number
    for (const age of [0.5, 2, 5, 12, 30]) {
      setRecord(region, id, { ...record, bornAt: region.time - age })
      const bits = formingBits(region, recordOf(region, id) as SystemRecord)
      for (const planet of planets) {
        expect(((bits >>> planet.index) & 1) === 1).toBe(age < formsAt(seed, id, planet))
      }
    }
    setRecord(region, id, { ...record, bornAt: born - FORMATION_MAX })
    expect(formingBits(region, recordOf(region, id) as SystemRecord)).toBe(0)
    const frame = allocateFrame(16)
    fillFrame(region, frame)
    expect(frame.sysForming[region.bodies.indexOf(id)]).toBe(0)
  })

  test('a lost slot is never reported as forming', () => {
    const seed = seedWithPlanets(3)
    const region = regionWith(seed, true)
    const id = addBornStar(region, 0, 0, 12)
    const record = recordOf(region, id) as SystemRecord
    setRecord(region, id, { ...record, mask: 0b1 })
    expect(formingBits(region, recordOf(region, id) as SystemRecord) & 1).toBe(0)
  })

  test('a close pass strips only the slots that have formed', () => {
    const seed = seedWithPlanets(3)
    const region = regionWith(seed, true)
    Object.assign(STRIP, { scale: 1000 })
    const host = addBornStar(region, 0, 0, 12)
    const { planets } = systemOfStar(seed, host)
    const record = recordOf(region, host) as SystemRecord
    const age = Math.max(...planets.filter((p) => isGiant(p)).map((p) => formsAt(seed, host, p)), 0) + 0.5
    const forming = planets.filter((p) => formsAt(seed, host, p) > age + 2)
    expect(forming.length).toBeGreaterThan(0)
    setRecord(region, host, { ...record, bornAt: region.time - age })
    region.addBody({ kind: Kind.Star, x: 1.5, y: 0, mass: 1.5 })
    stepFor(region, Math.round(1 / STRIP.rateHz / GAME_SIM.dt))
    const after = recordOf(region, host) as SystemRecord
    for (const planet of forming) {
      expect((after.mask >>> planet.index) & 1).toBe(0)
      expect(isForming(region, after, planet)).toBe(true)
    }
    expect(after.mask).not.toBe(0)
  })

  test('a white dwarf copy of the record keeps bornAt', () => {
    const seed = seedWithPlanets(2)
    const region = regionWith(seed, true)
    const star = addBornStar(region, 0, 0, 5)
    const born = (recordOf(region, star) as SystemRecord).bornAt
    setFuel(region, star, 1)
    for (let s = 0; s < 120 && region.bodies.id.subarray(0, region.bodies.count).every((_, i) => region.bodies.kind[i] !== Kind.WhiteDwarf); s++) {
      region.step()
      region.events.drain()
    }
    const wd = region.bodies.id[Array.from(region.bodies.kind.subarray(0, region.bodies.count)).indexOf(Kind.WhiteDwarf)]
    expect(recordOf(region, wd)?.bornAt).toBe(born)
  })
})

describe('a slot lost while it is still forming never formed', () => {
  function bornWithAge(seed: number, age: number): { region: Region; id: number } {
    const region = regionWith(seed, true)
    const id = addBornStar(region, 0, 0, 12)
    setRecord(region, id, { ...(recordOf(region, id) as SystemRecord), bornAt: region.time - age })
    return { region, id }
  }

  test('hidden orbits of a young star become never-formed: hidden and masked, but not lost on the frame', () => {
    const seed = seedWithPlanets(3)
    const { region, id } = bornWithAge(seed, 0)
    hideOrbits(region, id, 0b110)
    const record = recordOf(region, id) as SystemRecord
    expect(record.hidden).toBe(0b110)
    expect(record.mask & 0b110).toBe(0b110)
    expect(record.never).toBe(0b110)
    const bits = formingBits(region, record)
    expect(bits >>> 8).toBe(0b110)
    expect(bits & 0b110).toBe(0)
  })

  test('hidden orbits of a formed slot stay an ordinary loss', () => {
    const seed = seedWithPlanets(3)
    const { region, id } = bornWithAge(seed, 0)
    const first = systemOfStar(seed, id).planets[0]
    setRecord(region, id, { ...(recordOf(region, id) as SystemRecord), bornAt: region.time - formsAt(seed, id, first) - 0.01 })
    hideOrbits(region, id, 1)
    const record = recordOf(region, id) as SystemRecord
    expect(record.mask & 1).toBe(1)
    expect(record.never).toBeUndefined()
    expect(formingBits(region, record) >>> 8).toBe(0)
  })

  test('with the switch off hiding orbits writes the record exactly as before', () => {
    const seed = seedWithPlanets(3)
    const region = regionWith(seed, false)
    const id = addBornStar(region, 0, 0, 12)
    hideOrbits(region, id, 0b110)
    expect(recordOf(region, id)).toEqual({ sysId: id, mask: 0b110, cut: 0, rogueIdx: NO_ROGUE, hidden: 0b110 })
  })

  test('a retired young star marks its forming slots never-formed and its formed ones lost', () => {
    const seed = seedWithPlanets(3)
    const { region, id } = bornWithAge(seed, 0)
    retireSystem(region, id)
    const record = recordOf(region, id) as SystemRecord
    const { planets } = systemOfStar(seed, id)
    expect(record.mask).toBe(0xffffffff)
    expect(record.never).toBe(planets.reduce((bits, planet) => bits | (1 << planet.index), 0))
  })

  test('a white dwarf engulfing a young system marks the forming slots it reaches never-formed', () => {
    const seed = seedWithPlanets(4)
    const region = regionWith(seed, true)
    const star = addBornStar(region, 0, 0, 5)
    const before = recordOf(region, star) as SystemRecord
    const { planets } = systemOfStar(seed, star)
    setFuel(region, star, 1)
    for (let s = 0; s < 120 && region.bodies.id.subarray(0, region.bodies.count).every((_, i) => region.bodies.kind[i] !== Kind.WhiteDwarf); s++) {
      region.step()
      region.events.drain()
    }
    const wd = region.bodies.id[Array.from(region.bodies.kind.subarray(0, region.bodies.count)).indexOf(Kind.WhiteDwarf)]
    const after = recordOf(region, wd) as SystemRecord
    const expected = planets.reduce((bits, planet) => (planet.x < after.cut && formsAt(seed, star, planet) > region.time - (before.bornAt as number) ? bits | (1 << planet.index) : bits), 0)
    expect(after.cut).toBeGreaterThan(0)
    expect(expected).not.toBe(0)
    expect(after.never ?? 0).toBe(expected)
  })
})

describe('release at death', () => {
  test('a young star that goes supernova releases only the slots that had formed', () => {
    const seed = seedWithPlanets(4)
    const region = regionWith(seed, true)
    const id = addBornStar(region, 0, 0, 40)
    expect(id).toBe(1)
    const { planets } = systemOfStar(seed, id)
    setFuel(region, id, 1)
    const stripped: number[] = []
    for (let s = 0; s < 120; s++) {
      region.step()
      for (const event of region.events.drain()) {
        if (event.type === 'planetStripped') {
          stripped.push(event.index)
        }
      }
    }
    const age = region.time
    for (const index of stripped) {
      expect(formsAt(seed, id, planets[index])).toBeLessThanOrEqual(age)
    }
    expect(stripped.length).toBeLessThan(planets.length)
  })
})

describe('the planets option', () => {
  const OPTIONS: UniverseOptions = { ...configUniverseDefaults() }

  test('a universe key ignores the option while it is ready and changes when it is forming', () => {
    const key = universeKey(2, OPTIONS)
    expect(universeKey(2, { ...OPTIONS, planets: 'ready' })).toBe(key)
    expect(universeKey(2, { ...OPTIONS, planets: 'forming' })).not.toBe(key)
  })

  test('the URL parameter reads forming and leaves the options untouched otherwise', () => {
    expect(optionsFromSearch('?seed=2', OPTIONS)).toEqual(OPTIONS)
    expect(optionsFromSearch('?seed=2&planets=ready', OPTIONS)).toEqual(OPTIONS)
    expect(optionsFromSearch('?seed=2&planets=forming', OPTIONS).planets).toBe('forming')
  })

  test('the frame carries the forming column in its transferables', () => {
    const frame = allocateFrame(8)
    expect(frameTransferables(frame).some((buffer) => buffer === (frame.sysForming.buffer as ArrayBuffer))).toBe(true)
  })
})
