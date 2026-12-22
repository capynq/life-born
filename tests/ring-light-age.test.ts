import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { collectSystems, SYSTEM_DRAW_CAP } from '../src/render/sceneSystems'
import type { SystemRoster } from '../src/render/sceneState'
import type { Camera } from '../src/render/camera'
import type { BodyView } from '../src/render/view'
import { HabitabilityCache, summarizeStar, type StarFrame } from '../src/render/planetOverlay'
import { ageHost, hostTimeOf, isHabitable, summarizeSystem } from '../src/systems/habitability'
import { lifetimeOfMass } from '../src/systems/star'
import { planetStateFor } from '../src/systems/classify'
import { starLight } from '../src/systems/star'
import { systemOfStar } from '../src/systems/seed'
import type { SystemSpec } from '../src/systems/types'

const SEED = 7
const MASS = 12
const SUN_FUEL_NOW = 0.46
const EMPTY_SPEC_FOR_TEST: SystemSpec = { designation: '', planets: [], belts: [] }

function firstStarWhoseWorldsMove(age: number): number {
  for (let id = 1; id < 400; id++) {
    const spec = systemOfStar(SEED, id)
    const aged = ageHost(MASS, null, { ageSeconds: age, kind: Kind.Star, giant: false })
    const before = summarizeSystem(spec, MASS).worlds ?? []
    const after = summarizeSystem(spec, aged.mass).worlds ?? []
    if (before.join() !== after.join()) {
      return id
    }
  }
  throw new Error('no star whose worlds move with age')
}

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
    spec: EMPTY_SPEC_FOR_TEST,
    full: EMPTY_SPEC_FOR_TEST,
    light: starLight(0),
    mass: 0,
    pair: null,
  }))
  return { slots, count: 0, labels: [] }
}

const camera = { zoom: 1, viewW: 4000, viewH: 4000, worldToScreenX: (x: number) => x, worldToScreenY: (y: number) => y } as unknown as Camera

describe('the zone ring uses the aged host light, as the cache does', () => {
  test('the slot light and the cache give the same habitable worlds for the same star', () => {
    const age = SUN_FUEL_NOW * lifetimeOfMass(MASS)
    const id = firstStarWhoseWorldsMove(age)
    const view: BodyView = {
      count: 1,
      kind: [Kind.Star],
      x: [2000],
      y: [2000],
      radius: [1],
      mass: [MASS],
      id: [id],
      flags: [0],
      age: [age],
      sysId: [id],
      sysMask: [0],
      sysCut: [0],
    }
    const roster = emptyRoster()
    collectSystems(roster, view, camera, 1, (sysId) => systemOfStar(SEED, sysId), SEED, { systemVisible: false, habitableVisible: false, lavaVisible: false })
    expect(roster.count).toBe(1)
    const slot = roster.slots[0]
    expect(slot.light.lum).toBeGreaterThan(starLight(MASS).lum)

    const frame: StarFrame = { count: 1, kind: view.kind, mass: [MASS], x: [2000], y: [2000], id: [id], sysId: [id], sysMask: [0], sysCut: [0], age: [age], flags: [0] }
    const cache = new HabitabilityCache(
      (_starId, mass, sysId, mask, cut, pair) => summarizeStar(SEED, sysId, mass, mask, cut, pair),
    )
    cache.refresh(frame, 0, true)
    const cached = cache.get(id)
    expect(cached).toBeDefined()

    const ringWorlds = systemOfStar(SEED, id)
      .planets.filter((p) => isHabitable(planetStateFor(p, slot.light)))
      .map((p) => p.index)
    expect(ringWorlds).toEqual([...(cached?.worlds ?? [])].sort((a, b) => a - b))
    expect(hostTimeOf(view, 0).ageSeconds).toBe(age)
  })
})
