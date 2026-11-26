import { describe, expect, test } from 'bun:test'
import { GAME_SIM } from '../src/config'
import type { SimEvent } from '../src/engine/events'
import { Region } from '../src/engine/region'
import { accretionFeature, ignite } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { lifeFeature } from '../src/features/life'
import { readRogue } from '../src/features/life/rogueRead'
import { lifeSystem } from '../src/features/life/tick'
import { LIFE_STRIDE } from '../src/features/life/types'
import { METALS } from '../src/features/metals'
import { noteAbsorption, planetSystemsFeature, recordOf, SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { Flag, Kind } from '../src/sim/bodies'
import { effectivePlanet } from '../src/systems/bombardment'
import { LIFE_CAUSE, openLife, rogueWorld, stepLadder } from '../src/systems/life'
import { lifeSlotKind, moonTopRung, rogueDrawSlot, rogueMode } from '../src/systems/moons'
import { specFor } from '../src/systems/specMemo'
import type { PlanetSpec } from '../src/systems/types'
import { noWindHooks } from './mass-ledger'

const STAR_MASS = 12
const RELEASED = 493
const FIRST_READ = 500
const FAR = 20000

function regionWith(seed: number): Region {
  return new Region(seed, GAME_SIM).install(collisionsFeature).install(dustCapFeature).install(accretionFeature).install(stellarEvolutionFeature).install(planetSystemsFeature).install(lifeFeature)
}

function bornStar(region: Region): number {
  const id = region.addBody({ kind: Kind.Dust, x: 0, y: 0, mass: STAR_MASS })
  region.bodies.metal[region.bodies.indexOf(id)] = STAR_MASS * METALS.solar
  ignite(region, region.bodies.indexOf(id), 'pairs')
  return id
}

/* A seed whose first system has a planet `pick` accepts; with `top`, a wet one whose capped rogue ladder reaches many-celled life by FAR. */
function seedWith(pick: (planet: PlanetSpec) => boolean, top: boolean): { seed: number; planet: PlanetSpec } {
  for (let seed = 1; seed < 5000; seed++) {
    for (const planet of specFor(seed, 1).planets) {
      if (!pick(planet) || planet.index >= 8) {
        continue
      }
      const climbed = stepLadder(openLife(rogueDrawSlot(planet.index), 2, RELEASED), rogueWorld(seed, 1), RELEASED, FAR, moonTopRung(2))
      if (!top || climbed.rung === moonTopRung(2)) {
        return { seed, planet }
      }
    }
  }
  throw new Error('no rogue seed')
}

const wetHeavy = (planet: PlanetSpec): boolean => rogueMode(planet) === 2
const dryHeavy = (planet: PlanetSpec): boolean => (planet.composition === 'rocky' || planet.composition === 'icy') && rogueMode(planet) === 0 && rogueMode(effectivePlanet(planet, 1 << planet.index, 0)) === 2

interface Scene {
  region: Region
  star: number
  rogue: number
  planet: PlanetSpec
}

function sceneOf(seed: number, planet: PlanetSpec, traits = 0): Scene {
  const region = regionWith(seed)
  const star = bornStar(region)
  region.time = RELEASED
  const rogue = region.addBody({ kind: Kind.Planet, x: 40, y: 0, mass: 0.01, radius: 0.05, flags: Flag.Rogue })
  region.component<SystemRecord>(SYSTEM_COMPONENT).set(rogue, { sysId: star, mask: 0, cut: 0, rogueIdx: planet.index, ...(traits === 0 ? {} : { traits }) })
  return { region, star, rogue, planet }
}

function readAt(scene: Scene, time: number): SimEvent[] {
  const { region, rogue } = scene
  const index = region.bodies.indexOf(rogue)
  region.time = time
  region.bodies.age[index] = time - RELEASED
  readRogue(region, index, recordOf(region, rogue) as SystemRecord, time)
  return region.events.drain().filter((event) => event.type === 'lifeRose' || event.type === 'lifeFell')
}

describe('rogue life (LB-8 P2c)', () => {
  noWindHooks()

  test('a wet heavy rogue opens in the dark at its release, by its own slot, and climbs under ice no further than many-celled', () => {
    const { seed, planet } = seedWith(wetHeavy, true)
    const scene = sceneOf(seed, planet)
    readAt(scene, FIRST_READ)
    const record = recordOf(scene.region, scene.rogue) as SystemRecord
    expect(record.life).toEqual([{ ...openLife(rogueDrawSlot(planet.index), 2, RELEASED), banked: FIRST_READ - RELEASED }])
    expect(record.lifeAt).toBe(FIRST_READ)
    const events: SimEvent[] = []
    for (let t = FIRST_READ + LIFE_STRIDE; t <= FAR; t += LIFE_STRIDE) {
      events.push(...readAt(scene, t))
    }
    expect((recordOf(scene.region, scene.rogue) as SystemRecord).life?.[0]).toMatchObject({ slot: rogueDrawSlot(planet.index), mode: 2, rung: 5 })
    expect(events.length).toBeGreaterThan(0)
    for (const event of events) {
      expect(event).toMatchObject({ type: 'lifeRose', sysId: scene.star, hostId: scene.rogue, index: rogueDrawSlot(planet.index), mode: 2 })
      expect(lifeSlotKind((event as { index: number }).index)).toBe('rogue')
    }
  })

  test('the tick reads a rogue on its grid; a dry or light rogue gains nothing', () => {
    const wet = seedWith(wetHeavy, false)
    const scene = sceneOf(wet.seed, wet.planet)
    const dry = seedWith((planet) => rogueMode(planet) === 0, false)
    const bare = sceneOf(dry.seed, dry.planet)
    for (const { region, rogue } of [scene, bare]) {
      for (let t = RELEASED + 1; t <= RELEASED + 2 * LIFE_STRIDE; t++) {
        region.time = t
        region.bodies.age[region.bodies.indexOf(rogue)] = t - RELEASED
        lifeSystem.update(region, 1)
      }
    }
    expect((recordOf(scene.region, scene.rogue) as SystemRecord).life?.[0]).toMatchObject({ slot: rogueDrawSlot(wet.planet.index), mode: 2, since: RELEASED })
    const record = recordOf(bare.region, bare.rogue) as SystemRecord
    expect(Object.hasOwn(record, 'life') || Object.hasOwn(record, 'lifeAt')).toBe(false)
  })

  test('an absorbed living rogue falls first, with cause merger and its own slot', () => {
    const { seed, planet } = seedWith(wetHeavy, false)
    const scene = sceneOf(seed, planet)
    readAt(scene, FIRST_READ)
    const record = recordOf(scene.region, scene.rogue) as SystemRecord
    record.life = [{ ...(record.life?.[0] ?? openLife(rogueDrawSlot(planet.index), 2, RELEASED)), rung: 3 }]
    const { region } = scene
    noteAbsorption(region, region.bodies.indexOf(scene.star), region.bodies.indexOf(scene.rogue))
    const events = region.events.drain().filter((event) => event.type === 'lifeFell')
    expect(events).toMatchObject([{ type: 'lifeFell', sysId: scene.star, hostId: scene.rogue, index: rogueDrawSlot(planet.index), from: 3, to: 0, mode: 2, cause: LIFE_CAUSE.merger }])
  })

  test('a rogue\'s traits are its own: a comet-wet dry rogue opens a spell, and its origin system reads the same as without them', () => {
    const { seed, planet } = seedWith(dryHeavy, false)
    const plain = sceneOf(seed, planet)
    const flipped = sceneOf(seed, planet, 1 << planet.index)
    for (const scene of [plain, flipped]) {
      const { region } = scene
      for (let t = RELEASED + 1; t <= RELEASED + 4 * LIFE_STRIDE; t++) {
        region.time = t
        region.bodies.age[region.bodies.indexOf(scene.rogue)] = t - RELEASED
        region.bodies.age[region.bodies.indexOf(scene.star)] = t
        lifeSystem.update(region, 1)
      }
    }
    expect((recordOf(plain.region, plain.rogue) as SystemRecord).life).toBeUndefined()
    expect((recordOf(flipped.region, flipped.rogue) as SystemRecord).life?.[0]).toMatchObject({ slot: rogueDrawSlot(planet.index), mode: 2 })
    const host = (scene: Scene): SystemRecord => recordOf(scene.region, scene.star) as SystemRecord
    expect(host(flipped)).toEqual(host(plain))
    expect(host(flipped).traits).toBeUndefined()
  })
})
