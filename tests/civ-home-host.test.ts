import { describe, expect, test } from 'bun:test'
import { civStateOf } from '../src/features/civs'
import { captureHost, noteAbsorption, noteRemnantExplosion, noteStarDeath, noteStarStarMerger, SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { Kind } from '../src/sim/bodies'
import { BRINK_CAUSE, END, STAGE, TP } from '../src/systems/civ/config'
import type { Civ } from '../src/systems/civ/types'
import { MINDS_RUNG } from '../src/systems/life'
import type { SimHost } from '../src/worker/simHost'
import { FIXTURE_COARSE, FIXTURE_MINDS, openSave, worldOf } from './helpers/civSim'

/* The owner default (docs/decisions.md 2026-11-25): a world destroyed before its civ leaves ends the civ, a physics ending; an inward civ that loses its world reaches its brink (powers design 2.4). A home host can leave the universe with its record: a supernova to a neutron star or black hole, the lighter star of a star-star merger, a star swallowed by a black hole. Each case below drives the planet-system hooks in the order their call sites use (stellarEvolution, accretion), then steps once and asks the civ whether it heard. */

const TIMEOUT = 120_000

interface Home {
  host: SimHost
  civ: Civ
  index: number
}

function homeOf(host: SimHost, civ: Civ): Home {
  const hostId = civStateOf(host.region).host[civ.home]
  const index = host.region.bodies.indexOf(hostId)
  expect(index).toBeGreaterThanOrEqual(0)
  expect(host.region.bodies.kind[index]).toBe(Kind.Star)
  const record = host.region.component<SystemRecord>(SYSTEM_COMPONENT).get(hostId)
  const entry = record?.life?.find((e) => e.slot === civ.slot)
  expect(entry !== undefined && entry.mode !== 0 && entry.rung >= MINDS_RUNG).toBe(true)
  return { host, civ, index }
}

/* The minds fixture (seed 2, 2,200 game-s) back-fills two civs at RISING on its first step; civ 0 leaves its world 49 steps later, so one step after the loss it must have heard it. */
function risingHome(): Home {
  const host = openSave(FIXTURE_MINDS)
  host.region.step()
  const civ = worldOf(host).civs[0]
  expect(civ.stage).toBe(STAGE.rising)
  return homeOf(host, civ)
}

function addStar(host: SimHost, near: number, mass: number): number {
  const { bodies } = host.region
  const id = host.region.addBody({ kind: Kind.Star, x: bodies.x[near] + 0.01, y: bodies.y[near], vx: bodies.vx[near], vy: bodies.vy[near], mass })
  return bodies.indexOf(id)
}

function supernova(home: Home): void {
  const { region } = home.host
  const dying = captureHost(region, home.index)
  region.removeBody(home.index)
  const remnant = region.addBody({ kind: Kind.NeutronStar, x: dying.x, y: dying.y, vx: dying.vx, vy: dying.vy, mass: 1.4 })
  noteStarDeath(region, dying, remnant, Kind.NeutronStar)
}

/* A merger with a second star, heavier or lighter than the home; the remnant is a star, as accretion's star-star collision can spawn. Bodies are appended, so the home's index holds until the removals, which go highest index first as in accretion. */
function merger(home: Home, homeIsHeavy: boolean): void {
  const { region } = home.host
  const { bodies } = region
  const mass = bodies.mass[home.index]
  const other = addStar(home.host, home.index, homeIsHeavy ? mass / 2 : mass * 2)
  const self = captureHost(region, home.index)
  const partner = captureHost(region, other)
  const [heavy, light] = homeIsHeavy ? [self, partner] : [partner, self]
  region.removeBody(Math.max(home.index, other))
  region.removeBody(Math.min(home.index, other))
  const remnant = region.addBody({ kind: Kind.Star, x: heavy.x, y: heavy.y, vx: heavy.vx, vy: heavy.vy, mass: heavy.mass + light.mass })
  noteStarStarMerger(region, heavy, light, remnant, Kind.Star)
}

function swallowed(home: Home): void {
  const { region } = home.host
  const { bodies } = region
  const holeId = region.addBody({ kind: Kind.BlackHole, x: bodies.x[home.index], y: bodies.y[home.index], vx: bodies.vx[home.index], vy: bodies.vy[home.index], mass: 200 })
  noteAbsorption(region, bodies.indexOf(holeId), home.index)
  region.removeBody(home.index)
}

function expectWorldLost(home: Home): void {
  home.host.region.step()
  expect({ stage: home.civ.stage, cause: home.civ.cause }).toEqual({ stage: STAGE.ended, cause: END.worldLost })
}

describe('a civ that has not left its world ends with it', () => {
  test('control: the heavier star of a merger hands its record on, its worlds fall from minds at once (mergedLife), and the civ ends', () => {
    const home = risingHome()
    merger(home, true)
    expectWorldLost(home)
  }, TIMEOUT)

  test('its host goes supernova (a neutron star remnant, the record not handed on)', () => {
    const home = risingHome()
    supernova(home)
    expectWorldLost(home)
  }, TIMEOUT)

  test('its host is the lighter star of a merger', () => {
    const home = risingHome()
    merger(home, false)
    expectWorldLost(home)
  }, TIMEOUT)

  /* noteAbsorption emits neither lifeFell nor hostMoved: the light closes only at the next refresh (up to REFRESH_STEPS later), by when a RISING civ may have left a world that is gone. */
  test('its host is swallowed by a black hole, heard within the step', () => {
    const home = risingHome()
    swallowed(home)
    expectWorldLost(home)
  }, TIMEOUT)
})

describe('an inward civ that loses its world reaches its brink', () => {
  test('its host goes supernova: the brink turning point opens with cause home', () => {
    const host = openSave(FIXTURE_COARSE)
    const w = worldOf(host)
    const records = host.region.component<SystemRecord>(SYSTEM_COMPONENT)
    const state = civStateOf(host.region)
    const civ = w.live
      .map((id) => w.civs[id])
      .find((c) => {
        const entry = records.get(state.host[c.home])?.life?.find((e) => e.slot === c.slot)
        return c.stage === STAGE.inward && c.endured === 0 && c.tpCount >= 2 && c.tpState[TP.brink] === 0 && entry !== undefined && entry.mode !== 0 && entry.rung >= MINDS_RUNG
      })
    if (civ === undefined) {
      throw new Error('no inward civ on a living world in the coarse fixture')
    }
    supernova(homeOf(host, civ))
    host.region.step()
    expect({ brink: civ.tpState[TP.brink] !== 0, cause: civ.tpCause[TP.brink] }).toEqual({ brink: true, cause: BRINK_CAUSE.home })
  }, TIMEOUT)
})

describe('a home host that explodes outright', () => {
  /* explode() in remnantLimits: captureHost, removeBody, then noteRemnantExplosion, which hands nothing on. The fixture's host is a star; the hook reads only the captured record. */
  test('a type Ia takes the world, heard within the step', () => {
    const home = risingHome()
    const { region } = home.host
    const dying = captureHost(region, home.index)
    region.removeBody(home.index)
    noteRemnantExplosion(region, dying)
    expectWorldLost(home)
  }, TIMEOUT)
})
