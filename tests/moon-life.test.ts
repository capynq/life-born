import { describe, expect, test } from 'bun:test'
import { GAME_SIM } from '../src/config'
import type { SimEvent } from '../src/engine/events'
import { Region } from '../src/engine/region'
import { accretionFeature, ignite } from '../src/features/accretion'
import { heardOf, listen } from '../src/features/civs/hooks'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { lifeFeature, lifeFrame, lifeRowsOf } from '../src/features/life'
import { lightAtAge, moonHostFacts } from '../src/features/life/facts'
import { readMoonsOf } from '../src/features/life/moonRead'
import { lifeSystem } from '../src/features/life/tick'
import { LIFE_STRIDE } from '../src/features/life/types'
import { METALS } from '../src/features/metals'
import { captureHost, noteStarStarMerger, planetSystemsFeature, recordOf, SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { Flag, Kind } from '../src/sim/bodies'
import { formsAt } from '../src/systems/formation'
import { LIFE_CAUSE, lifeDigest, MINDS_RUNG, moonWorld, openLife, planetLifeDigest, rogueWorld, stalled, stepLadder, type LifeRecord, type LifeSlot } from '../src/systems/life'
import { isPlanetLifeSlot, lifeSlotKind, moonCandidates, moonDrawSlot, moonOfLifeSlot, moonStateFor, moonTopRung, rogueDrawSlot, rogueIdxOfLifeSlot, rogueMode, type MoonFacts } from '../src/systems/moons'
import { specFor } from '../src/systems/specMemo'
import type { PlanetSpec } from '../src/systems/types'
import { noWindHooks } from './mass-ledger'

const STAR_MASS = 12
const HORIZON = 3000
const FAR = 1e7

function regionWith(seed: number): Region {
  return new Region(seed, GAME_SIM).install(collisionsFeature).install(dustCapFeature).install(accretionFeature).install(stellarEvolutionFeature).install(planetSystemsFeature).install(lifeFeature)
}

function bornStar(region: Region): number {
  const id = region.addBody({ kind: Kind.Dust, x: 0, y: 0, mass: STAR_MASS })
  region.bodies.metal[region.bodies.indexOf(id)] = STAR_MASS * METALS.solar
  ignite(region, region.bodies.indexOf(id), 'pairs')
  return id
}

interface Scene {
  region: Region
  star: number
  parent: PlanetSpec
  moon: MoonFacts
  slot: number
  mode: 1 | 2
}

/* A star of the first system whose moon `moon` carries life of `mode` from birth to HORIZON, and (when `top`) whose capped ladder reaches its top by then. */
function sceneWith(mode: 1 | 2, top: boolean): Scene {
  for (let seed = 1; seed < 5000; seed++) {
    const spec = specFor(seed, 1)
    for (const moon of moonCandidates(seed, 1)) {
      const parent = spec.planets[moon.slot]
      const region = regionWith(seed)
      const star = bornStar(region)
      const facts = moonHostFacts(region, region.bodies.indexOf(star), recordOf(region, star) as SystemRecord)
      if (moonStateFor(parent, moon, lightAtAge(facts, 0)).mode !== mode || moonStateFor(parent, moon, lightAtAge(facts, HORIZON)).mode !== mode) {
        continue
      }
      const slot = moonDrawSlot(moon.slot, moon.moon)
      const formed = formsAt(seed, 1, parent)
      const climbed = stepLadder(openLife(slot, mode, formed), moonWorld(seed, 1, parent, 0), formed, HORIZON - LIFE_STRIDE, moonTopRung(mode))
      if (!top || climbed.rung === moonTopRung(mode)) {
        return { region, star, parent, moon, slot, mode }
      }
    }
  }
  throw new Error('no moon scene')
}

/* Reads the host's moons on the stride grid up to `until`, its age kept with the clock, and returns the life events. */
function readUntil(scene: Scene, from: number, until: number): SimEvent[] {
  const { region, star } = scene
  const index = region.bodies.indexOf(star)
  const events: SimEvent[] = []
  for (let t = from; t <= until; t += LIFE_STRIDE) {
    region.time = t
    region.bodies.age[index] = t
    readMoonsOf(region, index, recordOf(region, star) as SystemRecord, t, undefined)
    events.push(...region.events.drain().filter((event) => event.type === 'lifeRose' || event.type === 'lifeFell'))
  }
  return events
}

const moonEntry = (scene: Scene): LifeSlot | undefined => recordOf(scene.region, scene.star)?.moonLife?.find((entry) => entry.slot === scene.slot)

describe('moon life (LB-8 P2c)', () => {
  noWindHooks()

  test('an ocean moon opens at its parent\'s formation and climbs, by its own slot, and stops at many-celled', () => {
    const scene = sceneWith(2, true)
    const before = { ...(recordOf(scene.region, scene.star) as SystemRecord) }
    const events = readUntil(scene, LIFE_STRIDE, HORIZON)
    const entry = moonEntry(scene) as LifeSlot
    expect(entry).toMatchObject({ slot: scene.slot, mode: 2, rung: 5 })
    expect(entry.since).toBe(formsAt(scene.region.seed, 1, scene.parent))
    const own = events.filter((event) => (event as { index: number }).index === scene.slot)
    expect(own.length).toBeGreaterThan(0)
    for (const event of own) {
      expect(event).toMatchObject({ type: 'lifeRose', hostId: scene.star, sysId: 1, index: scene.slot, mode: 2 })
    }
    for (const event of events) {
      const step = event as unknown as { index: number; mode: 1 | 2; to: number }
      expect(lifeSlotKind(step.index)).toBe('moon')
      expect(step.to).toBeLessThanOrEqual(moonTopRung(step.mode))
    }
    const after = recordOf(scene.region, scene.star) as SystemRecord
    expect(after.life).toEqual(before.life)
    expect(after.lifeAt).toBe(before.lifeAt)
    expect(after.moonAt).toBe(scene.region.time)
    readUntil(scene, HORIZON + LIFE_STRIDE, HORIZON + 40 * LIFE_STRIDE)
    expect(moonEntry(scene)?.rung).toBe(5)
  })

  test('a surface moon climbs to land and no further', () => {
    const scene = sceneWith(1, true)
    readUntil(scene, LIFE_STRIDE, HORIZON)
    expect(moonEntry(scene)).toMatchObject({ slot: scene.slot, mode: 1, rung: 6 })
  })

  test('a thawed shell ends the spell with cause star, timed at the read', () => {
    const scene = sceneWith(2, false)
    readUntil(scene, LIFE_STRIDE, 600)
    const record = recordOf(scene.region, scene.star) as SystemRecord
    record.moonLife = (record.moonLife ?? []).map((entry) => (entry.slot === scene.slot ? { ...entry, rung: 4, banked: 0 } : entry))
    const index = scene.region.bodies.indexOf(scene.star)
    scene.region.bodies.mass[index] = STAR_MASS * 40
    const events = readUntil(scene, 612, 612).filter((event) => (event as { index: number }).index === scene.slot)
    expect(moonEntry(scene)).toMatchObject({ mode: 0, rung: 0, endedAt: 612, cause: LIFE_CAUSE.star })
    expect(events).toMatchObject([{ type: 'lifeFell', index: scene.slot, from: 4, to: 0, mode: 2, cause: LIFE_CAUSE.star }])
  })

  test('a stripped parent ends its moons: the entry goes and its fall is told with the moon\'s slot', () => {
    const scene = sceneWith(2, true)
    readUntil(scene, LIFE_STRIDE, HORIZON)
    const record = recordOf(scene.region, scene.star) as SystemRecord
    record.mask = (record.mask | (1 << scene.parent.index)) >>> 0
    const events = readUntil(scene, HORIZON + LIFE_STRIDE, HORIZON + LIFE_STRIDE).filter((event) => (event as { index: number }).index === scene.slot)
    expect(moonEntry(scene)).toBeUndefined()
    expect(events).toMatchObject([{ type: 'lifeFell', hostId: scene.star, index: scene.slot, from: 5, to: 0, cause: LIFE_CAUSE.star }])
  })

  test('a star-star merger ends every moon spell with cause merger, then the merged star reads its moons at once', () => {
    const scene = sceneWith(2, true)
    readUntil(scene, LIFE_STRIDE, HORIZON)
    const { region, star } = scene
    const lightId = region.addBody({ kind: Kind.Star, x: 5, y: 0, mass: 3 })
    const remnantId = region.addBody({ kind: Kind.Star, x: 0, y: 1, mass: STAR_MASS })
    region.bodies.age[region.bodies.indexOf(remnantId)] = 100
    region.time = HORIZON + 5
    region.events.drain()
    noteStarStarMerger(region, captureHost(region, region.bodies.indexOf(star)), captureHost(region, region.bodies.indexOf(lightId)), remnantId, Kind.Star)
    const merged = recordOf(region, remnantId) as SystemRecord
    const entry = merged.moonLife?.find((candidate) => candidate.slot === scene.slot) as LifeSlot
    expect(entry).toMatchObject({ mode: 2, since: region.time, rung: 0, tries: 1, endedAt: region.time, cause: LIFE_CAUSE.merger })
    expect(merged.moonAt).toBe(region.time)
    const falls = region.events.drain().filter((event) => event.type === 'lifeFell' && event.index === scene.slot)
    expect(falls).toMatchObject([{ hostId: remnantId, from: 5, to: 0, cause: LIFE_CAUSE.merger }])
  })

  test('the 1 Hz tick reads moons on the host\'s grid, and a host with no living-candidate moon gains nothing', () => {
    const scene = sceneWith(2, false)
    const { region, star } = scene
    const index = region.bodies.indexOf(star)
    for (let t = 1; t <= 4 * LIFE_STRIDE; t++) {
      region.time = t
      region.bodies.age[index] = t
      lifeSystem.update(region, 1 / 30)
    }
    expect(moonEntry(scene)).toMatchObject({ mode: 2, since: formsAt(region.seed, 1, scene.parent) })
    for (let seed = 1; seed < 200; seed++) {
      if (moonCandidates(seed, 1).length > 0) {
        continue
      }
      const bare = regionWith(seed)
      const id = bornStar(bare)
      readMoonsOf(bare, bare.bodies.indexOf(id), recordOf(bare, id) as SystemRecord, 100, undefined)
      const record = recordOf(bare, id) as SystemRecord
      expect(Object.hasOwn(record, 'moonLife') || Object.hasOwn(record, 'moonAt')).toBe(false)
      return
    }
    throw new Error('no bare system')
  })
})

describe('the ladder caps: no moon or rogue reaches minds', () => {
  test('over every candidate moon of 3,000 systems and the rogues of their slots, the capped ladder stops at its top while the same keys uncapped reach minds', () => {
    let uncappedMinds = 0
    let atTop = 0
    for (let sysId = 1; sysId <= 3000; sysId++) {
      const spec = specFor(7, sysId)
      for (const moon of moonCandidates(7, sysId)) {
        const parent = spec.planets[moon.slot]
        for (const mode of [1, 2] as const) {
          const world = moonWorld(7, sysId, parent, 0)
          const entry = openLife(moonDrawSlot(moon.slot, moon.moon), mode, 0)
          const top = moonTopRung(mode)
          const capped = stepLadder(entry, world, 0, FAR, top)
          expect(capped.rung).toBeLessThanOrEqual(top)
          expect(capped.rung).toBeLessThan(MINDS_RUNG)
          if (capped.rung === top) {
            atTop++
            expect(stalled(capped, world, top)).toBe(false)
          }
          uncappedMinds += stepLadder(entry, world, 0, FAR).rung === MINDS_RUNG ? 1 : 0
        }
      }
      for (const planet of spec.planets) {
        if (rogueMode(planet) !== 2) {
          continue
        }
        const world = rogueWorld(7, sysId)
        const entry = openLife(rogueDrawSlot(planet.index), 2, 0)
        expect(stepLadder(entry, world, 0, FAR, moonTopRung(2)).rung).toBeLessThanOrEqual(5)
        uncappedMinds += stepLadder(entry, world, 0, FAR).rung === MINDS_RUNG ? 1 : 0
      }
    }
    expect(atTop).toBeGreaterThan(100)
    expect(uncappedMinds).toBeGreaterThan(10)
  })

  test('the civ hooks hear no minds and no home fall from a moon climbing to its top', () => {
    const scene = sceneWith(2, true)
    listen(scene.region)
    readUntil(scene, LIFE_STRIDE, HORIZON)
    expect(moonEntry(scene)?.rung).toBe(5)
    expect(heardOf(scene.region)).toEqual([])
  })
})

describe('the life slot marker', () => {
  test('a planet is below 8, a moon 64 + 8 x slot + moon, a rogue 128 + its origin slot, and each comes back whole', () => {
    expect(isPlanetLifeSlot(7)).toBe(true)
    expect(isPlanetLifeSlot(moonDrawSlot(0, 0))).toBe(false)
    expect(lifeSlotKind(3)).toBe('planet')
    expect(lifeSlotKind(moonDrawSlot(7, 7))).toBe('moon')
    expect(lifeSlotKind(rogueDrawSlot(0))).toBe('rogue')
    expect(moonOfLifeSlot(moonDrawSlot(5, 3))).toEqual({ slot: 5, moon: 3 })
    expect(rogueIdxOfLifeSlot(rogueDrawSlot(6))).toBe(6)
  })

  test('the frame carries planet codes as before and moon and rogue slots whole, with the cause masked to 3 bits', () => {
    const scene = sceneWith(2, false)
    const { region, star } = scene
    const record = recordOf(region, star) as SystemRecord
    const planet: LifeSlot = { ...openLife(2, 1, 1), rung: 7, cause: LIFE_CAUSE.impact }
    const moon: LifeSlot = { ...openLife(moonDrawSlot(7, 7), 2, 2), rung: 5, cause: LIFE_CAUSE.merger }
    region.component<SystemRecord>(SYSTEM_COMPONENT).set(star, { ...record, life: [planet], moonLife: [moon] })
    const rogueId = region.addBody({ kind: Kind.Planet, x: 30, y: 0, mass: 0.01, flags: Flag.Rogue })
    region.component<SystemRecord>(SYSTEM_COMPONENT).set(rogueId, { sysId: star, mask: 0, cut: 0, rogueIdx: 6, life: [{ ...openLife(rogueDrawSlot(6), 2, 3), rung: 1 }], lifeAt: 3 })
    region.time = 100
    const frame = lifeFrame(region)
    expect(frame[1]).toBe(2 | (1 << 3) | (7 << 5) | (LIFE_CAUSE.impact << 8))
    const rows = lifeRowsOf(frame)
    expect(rows.map((row) => [row.hostId, row.slot, row.mode, row.rung, row.cause])).toEqual([
      [star, 2, 1, 7, LIFE_CAUSE.impact],
      [star, moonDrawSlot(7, 7), 2, 5, LIFE_CAUSE.merger],
      [rogueId, rogueDrawSlot(6), 2, 1, LIFE_CAUSE.none],
    ])
  })
})

describe('the life digest with moons and rogues', () => {
  const host: LifeRecord = { sysId: 3, key: 3, life: [{ ...openLife(1, 1, 5), rung: 2 }], lifeAt: 40 }
  const moon: LifeSlot = { ...openLife(moonDrawSlot(4, 1), 2, 6), rung: 1 }
  const rogue: LifeRecord = { sysId: 3, key: 11, rogue: true, life: [{ ...openLife(rogueDrawSlot(4), 2, 7), rung: 1 }], lifeAt: 41 }

  test('with no moon or rogue life the full digest is the planet-only one; moons and rogues move only the full one', () => {
    const plain = planetLifeDigest([host])
    expect(lifeDigest([host])).toBe(plain)
    const withMoon: LifeRecord = { ...host, moonLife: [moon], moonAt: 40 }
    expect(planetLifeDigest([withMoon, rogue])).toBe(plain)
    const full = lifeDigest([withMoon, rogue])
    expect(full).not.toBe(plain)
    expect(lifeDigest([rogue, withMoon])).toBe(full)
    expect(lifeDigest([{ ...withMoon, moonAt: 41 }, rogue])).not.toBe(full)
    expect(lifeDigest([{ ...withMoon, moonLife: [{ ...moon, rung: 2 }] }, rogue])).not.toBe(full)
    expect(lifeDigest([withMoon, { ...rogue, lifeAt: 42 }])).not.toBe(full)
    expect(lifeDigest([withMoon, { ...rogue, key: 12 }])).not.toBe(full)
  })
})
