import { describe, expect, test } from 'bun:test'
import { FrameIntake } from '../src/app/frameIntake'
import { WorldLookup, type WorldLookupDeps } from '../src/app/worldLookup'
import { Kind } from '../src/sim/bodies'
import type { Camera } from '../src/render/camera'
import { collectSystems, SYSTEM_DRAW_CAP } from '../src/render/sceneSystems'
import type { SystemRoster } from '../src/render/sceneState'
import { GAME_MASS_PER_SUN, starLight } from '../src/systems/star'
import { systemOfStar } from '../src/systems/seed'
import type { FrameData } from '../src/worker/protocol'
import { SimHost } from '../src/worker/simHost'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'

const SEED = 7
const GYR = 1e9
const OLD_AGE = (5 * GYR) / YEARS_PER_GAME_SECOND
const STAR_XY = 2000

const camera = { zoom: 1, viewW: 4000, viewH: 4000, worldToScreenX: (x: number) => x, worldToScreenY: (y: number) => y } as unknown as Camera

function emptyRoster(): SystemRoster {
  const slots = Array.from({ length: SYSTEM_DRAW_CAP }, () => ({
    index: 0,
    id: 0,
    sysId: 0,
    wx: 0,
    wy: 0,
    sx: 0,
    sy: 0,
    dist: 0,
    radius: 0,
    base: 1,
    spec: { designation: '', planets: [], belts: [] },
    full: { designation: '', planets: [], belts: [] },
    light: starLight(0),
    mass: 0,
    pair: null,
  }))
  return { slots, count: 0, labels: [] }
}

function starWithSystem(): { frame: FrameData; id: number } {
  const host = new SimHost({ seed: SEED, threads: 0, budgetMs: Infinity })
  const id = host.region.addBody({ kind: Kind.Star, x: STAR_XY, y: STAR_XY, mass: GAME_MASS_PER_SUN })
  const bodyIndex = host.region.bodies.indexOf(id)
  host.region.bodies.age[bodyIndex] = OLD_AGE
  return { frame: host.snapshot(0).frame, id }
}

function pageRingLight(frame: FrameData) {
  const intake = new FrameIntake({ latest: frame, onFrame: null } as unknown as ConstructorParameters<typeof FrameIntake>[0])
  const { view } = intake.render(frame, 0, 0, 0)
  const roster = emptyRoster()
  collectSystems(roster, view, camera, 1, (sysId) => systemOfStar(SEED, sysId), SEED, { systemVisible: false, habitableVisible: false, lavaVisible: false })
  expect(roster.count).toBe(1)
  return roster.slots[0].light
}

function cardLightOf(frame: FrameData, id: number) {
  const lookup = new WorldLookup({ seed: SEED, client: { latest: frame } } as unknown as WorldLookupDeps)
  return lookup.hostLightOf(frame, frame.id.subarray(0, frame.count).indexOf(id))
}

describe('the page system ring ages its star from the frame, as the card does', () => {
  test('an old star hosting a system gets the same aged light on the ring and the card', () => {
    const { frame, id } = starWithSystem()
    expect(systemOfStar(SEED, id).planets.length).toBeGreaterThan(0)
    expect(OLD_AGE).toBeGreaterThan(GYR / YEARS_PER_GAME_SECOND)

    const ring = pageRingLight(frame)
    const card = cardLightOf(frame, id)
    expect(ring).toEqual(card)

    const newborn: FrameData = { ...frame, age: new Float32Array(frame.age.length) }
    expect(pageRingLight(newborn)).not.toEqual(ring)
  })
})
