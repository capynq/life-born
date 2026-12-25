import { describe, expect, test } from 'bun:test'
import { createCrumbPort, type CrumbWorld } from '../src/app/crumbPort'
import { SelectionPhase, type SelectionPhaseDeps } from '../src/app/phases/selectionPhase'
import { SelectionControl, type SelectionControlDeps } from '../src/app/selectionControl'
import { StarHeirs, type StarHeirsDeps } from '../src/app/starHeirs'
import { WorldLookup, type WorldLookupDeps } from '../src/app/worldLookup'
import { GAME_SIM } from '../src/config'
import type { SimEvent } from '../src/engine/events'
import { Region } from '../src/engine/region'
import { accretionFeature, ignite } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { METALS } from '../src/features/metals'
import { NO_ROGUE, planetSystemsFeature, SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { stellarEvolutionFeature } from '../src/features/stellarEvolution'
import { setFuel } from '../src/features/stellarFuel'
import { Kind } from '../src/sim/bodies'
import { engulfX, isPresent, readSlot, systemOfStar, type PlanetSpec } from '../src/systems'
import { FORMATION_MAX } from '../src/systems/formation'
import { Selection } from '../src/ui/selection'
import { allocateFrame, fillFrame } from '../src/worker/frameData'
import type { FrameData } from '../src/worker/protocol'

const STAR = 1
const TICK_MS = 16

function seedWhere(fits: (planets: readonly PlanetSpec[]) => boolean, from = 1): number {
  for (let seed = from; ; seed++) {
    if (fits(systemOfStar(seed, STAR).planets)) {
      return seed
    }
  }
}

function regionOf(seed: number): Region {
  return new Region(seed, GAME_SIM).install(collisionsFeature).install(dustCapFeature).install(accretionFeature).install(stellarEvolutionFeature).install(planetSystemsFeature)
}

function addStar(region: Region, x: number, mass: number): number {
  const id = region.addBody({ kind: Kind.Dust, x, y: 0, mass })
  const { bodies } = region
  bodies.metal[bodies.indexOf(id)] = mass * METALS.solar
  ignite(region, bodies.indexOf(id), 'pairs')
  region.component<SystemRecord>(SYSTEM_COMPONENT).set(id, { sysId: id, mask: 0, cut: 0, rogueIdx: NO_ROGUE, bornAt: region.time - FORMATION_MAX })
  return id
}

function frameOf(region: Region): FrameData {
  const frame = allocateFrame(64)
  fillFrame(region, frame)
  frame.time = region.time
  return frame
}

/* The page as far as the choice of a world goes: what every event does to it ahead of the view, then what the frame says. */
function page(region: Region, successors: ReadonlyMap<number, number> = new Map()) {
  const { seed } = region
  const said: string[] = []
  const passed: unknown[][] = []
  const client = { latest: frameOf(region) }
  const selection = new Selection()
  const lookup = new WorldLookup({ seed, client, naming: { hostSpecOf: (sys: number) => systemOfStar(seed, sys) }, rogueCauses: { get: () => undefined } } as unknown as WorldLookupDeps)
  const selector = new SelectionControl({ model: selection, galaxyWatch: { drop: () => {}, sel: null }, milestones: { markDone: () => {} }, lookup, names: { endingOf: () => undefined }, client, now: () => 0 } as unknown as SelectionControlDeps)
  const shared = {
    client,
    selector,
    cam: { passFocus: (...of: unknown[]) => passed.push(['focus', ...of]) },
    closeUp: { passGoal: (...of: unknown[]) => passed.push(['goal', ...of]), easeToCap: (over: boolean) => passed.push(['ease', over]), worlds: { passAll: (...of: unknown[]) => passed.push(['globes', ...of]) } },
  }
  const heirs = new StarHeirs({ ...shared, intake: { pairs: { passing: null } } } as unknown as StarHeirsDeps)
  const phase = new SelectionPhase({ ...shared, selection, toasts: { push: (lines: unknown) => said.push(JSON.stringify(lines)), log: (lines: unknown) => said.push(JSON.stringify(lines)) }, names: { successorOf: (id: number) => successors.get(id) ?? null }, rogueCauses: { get: () => undefined }, lookup, impacts: { step: () => {} } } as unknown as SelectionPhaseDeps)
  let at = 0
  const c = { at, index: -1 }
  const tick = (events: readonly SimEvent[] = []): void => {
    client.latest = frameOf(region)
    events.forEach((event) => heirs.note(event))
    c.at = at += TICK_MS
    phase.resolve(c as never, client.latest)
  }
  tick()
  return {
    selector,
    selection,
    said,
    passed,
    c,
    /* On to the event, a tick a step, and a while after it, longer than a body may be missing. */
    until(type: SimEvent['type']): SimEvent {
      for (let k = 0; k < 4000; k++) {
        region.step()
        const events = region.events.drain()
        tick(events)
        const found = events.find((event) => event.type === type)
        if (found !== undefined) {
          for (let n = 0; n < 60; n++) {
            region.step()
            tick(region.events.drain())
          }
          return found
        }
      }
      throw new Error(`no ${type}`)
    },
    slot(planet: number) {
      const row = client.latest.id.indexOf(selection.id ?? -1)
      return readSlot(client.latest, row, systemOfStar(seed, client.latest.sysId[row]), planet)
    },
    frame: () => client.latest,
  }
}

function dying(mass: number, fits: (planets: readonly PlanetSpec[]) => boolean, from = 1) {
  const region = regionOf(seedWhere(fits, from))
  const star = addStar(region, 0, mass)
  setFuel(region, star, 1)
  region.events.drain()
  return { star, seed: region.seed, planets: systemOfStar(region.seed, star).planets, p: page(region) }
}

const SMALL = 5
const swallowed = (planet: PlanetSpec): boolean => planet.x < engulfX(SMALL)
const DWARF_FAMILY = (planets: readonly PlanetSpec[]): boolean => planets.some(swallowed) && planets.some((planet) => !swallowed(planet) && planet.moons.length > 0)

describe('the lone star of the chosen world becomes a white dwarf', () => {
  for (const moon of [null, 0]) {
    test(`${moon === null ? 'the world' : 'its moon'} stays chosen and followed round the dwarf`, () => {
      const { star, planets, p } = dying(SMALL, DWARF_FAMILY)
      const world = planets.find((planet) => !swallowed(planet) && planet.moons.length > 0)!
      if (moon === null) {
        p.selector.selectPlanet(star, world.index, world.name)
      } else {
        p.selector.selectMoon(star, world.index, moon)
      }
      p.selection.toggleFollow(true)
      const { remnantId } = p.until('starDied') as SimEvent & { type: 'starDied' }
      expect(remnantId).not.toBe(star)
      expect(p.selection.id).toBe(remnantId)
      expect(p.selector.planet).toMatchObject({ index: world.index, moon })
      expect([p.selection.following, p.selection.followsBody]).toEqual([true, true])
      expect(isPresent(p.slot(world.index))).toBe(true)
      expect(p.frame().id[p.c.index]).toBe(remnantId)
      expect(p.said).toEqual([])
      expect(p.passed).toEqual([['focus', star, 0, remnantId], ['goal', star, remnantId], ['globes', star, remnantId], ['ease', false]])
    })
  }

  test('one that the star swallowed as it swelled is said to be so', () => {
    const { star, planets, p } = dying(SMALL, DWARF_FAMILY)
    const world = planets.find(swallowed)!
    p.selector.selectPlanet(star, world.index, world.name)
    p.until('starDied')
    expect(p.selector.planet).toBeNull()
    expect(p.said).toHaveLength(1)
    expect(p.said[0]).toContain('swallowed')
  })

  test('its own close-up, and it is no choice of the player that the Rare bar would close on', () => {
    const { star, p } = dying(SMALL, DWARF_FAMILY)
    p.selector.selectStar(star)
    p.selector.chooseSelf()
    p.selection.toggleFollow(true)
    const { remnantId } = p.until('starDied') as SimEvent & { type: 'starDied' }
    expect(p.selector.bodyOfSelection()).toEqual({ starId: remnantId, planetIndex: null, moonIndex: null })
    expect([p.selection.following, p.selection.followsBody]).toEqual([true, true])
    expect(p.passed).toEqual([['focus', star, 0, remnantId], ['goal', star, remnantId], ['globes', star, remnantId], ['ease', false]])
    expect(p.selector.cameFrom(star)).toBe(true)
    p.selector.selectStar(remnantId)
    expect(p.selector.cameFrom(star)).toBe(false)
  })
})

describe('the lone star of the chosen world leaves a neutron star or a hole', () => {
  for (const mass of [40, 70]) {
    test(`which keeps no world: each goes on alone and chosen, or is lost (${mass})`, () => {
      const ways = { alone: 0, lost: 0 }
      for (let from = 1, slot = 0; ways.alone < 3 || ways.lost < 3; slot = (slot + 1) % 4) {
        const { star, seed, planets, p } = dying(mass, (all) => all.length >= 4, from)
        from = seed + 1
        p.selector.selectPlanet(star, planets[slot].index, planets[slot].name)
        p.selection.toggleFollow(true)
        const { remnantId } = p.until('starDied') as SimEvent & { type: 'starDied' }
        const frame = p.frame()
        const left = frame.id.indexOf(remnantId)
        expect([Kind.NeutronStar, Kind.BlackHole]).toContain(frame.kind[left] as never)
        expect(frame.sysId[left]).toBe(-1)
        const thrown = p.selection.id === null ? -1 : frame.id.indexOf(p.selection.id)
        if (thrown < 0) {
          expect(p.said).toHaveLength(1)
          ways.lost++
          continue
        }
        ways.alone++
        expect([frame.kind[thrown], frame.sysId[thrown], frame.rogueIdx[thrown]]).toEqual([Kind.Planet, star, planets[slot].index])
        expect(p.selection.following).toBe(true)
        expect(p.selector.cameFrom(star)).toBe(true)
      }
    })
  }
})

describe('the lone star of the chosen world runs into another', () => {
  function meeting(chosen: 'heavy' | 'light') {
    const region = regionOf(seedWhere((planets) => planets.length >= 3))
    const heavy = addStar(region, 0, 20)
    const light = addStar(region, 0.01, 12)
    region.events.drain()
    const star = chosen === 'heavy' ? heavy : light
    const { planets } = systemOfStar(region.seed, star)
    const p = page(region)
    return { star, planets, p }
  }

  test('a world of the heavier stays chosen round what the two became', () => {
    const { star, planets, p } = meeting('heavy')
    p.selector.selectPlanet(star, planets[0].index, planets[0].name)
    p.selection.toggleFollow(true)
    const { remnantId } = p.until('starCollision') as SimEvent & { type: 'starCollision' }
    expect(p.selection.id).toBe(remnantId)
    expect(p.selector.planet?.index).toBe(planets[0].index)
    expect(isPresent(p.slot(planets[0].index))).toBe(true)
    expect(p.selection.followsBody).toBe(true)
  })

  test('a world of the lighter is never taken for one of the other star', () => {
    for (const slot of [0, 1]) {
      const { star, planets, p } = meeting('light')
      p.selector.selectPlanet(star, planets[slot].index, planets[slot].name)
      p.until('starCollision')
      expect(p.selector.planet).toBeNull()
      expect(p.passed.some(([, , , to]) => to === undefined)).toBe(p.selection.id !== null)
    }
  })

  test('the close-up of either star goes on with it', () => {
    for (const [which, over] of [['heavy', false], ['light', true]] as const) {
      const { star, p } = meeting(which)
      p.selector.selectStar(star)
      p.selector.chooseSelf()
      p.selection.toggleFollow(true)
      const { remnantId } = p.until('starCollision') as SimEvent & { type: 'starCollision' }
      expect(p.selector.bodyOfSelection()).toMatchObject({ starId: remnantId, planetIndex: null })
      expect(p.passed.at(-1)).toEqual(['ease', over])
    }
  })
})

describe('a star chosen on the map that ends', () => {
  test('hands the choice on, and its galaxy is still named until the page has looked at the new body', () => {
    const region = regionOf(1)
    const star = addStar(region, 0, SMALL)
    setFuel(region, star, 1)
    region.events.drain()
    const successors = new Map<number, number>()
    const p = page(region, successors)
    p.selector.selectStar(star)
    const crumbs = createCrumbPort({ selection: p.selection, selector: p.selector, galaxyWatch: { ofStar: (id: number) => (id === star ? { uid: 4, name: 'Vela' } : undefined) }, ended: { hostOfEnded: () => undefined } } as unknown as CrumbWorld)
    expect(crumbs.galaxyOfStarName(star)).toBe('Vela')
    const remnantId = star + 1
    successors.set(star, remnantId)
    expect(p.until('starDied')).toMatchObject({ remnantId })
    expect(p.selection.id).toBe(remnantId)
    expect(crumbs.galaxyOfStarName(remnantId)).toBe('Vela')
    expect(crumbs.galaxyOfStarName(remnantId + 1)).toBeNull()
    p.selector.passTo(remnantId + 1)
    expect([star, remnantId, remnantId + 1].map((id) => p.selector.cameFrom(id))).toEqual([true, true, false])
    p.selector.selectStar(remnantId)
    expect(crumbs.galaxyOfStarName(remnantId)).toBeNull()
  })
})
