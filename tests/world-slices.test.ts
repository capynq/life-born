import { describe, expect, test } from 'bun:test'
import { CloseBodyRig, OWES, type RigPrep } from '../src/render/closeBodyRig'
import { Framebuffer } from '../src/render/framebuffer'
import { clearClimateCache, clearSurfaceCache, generateClimate, generateSurface, seasonBucket } from '../src/surface'
import { civFieldsOf, civFieldSlices } from '../src/surface/civFields'
import { climateSlices } from '../src/surface/climate'
import { surfaceSlices } from '../src/surface/generate'
import { moonSlices, moonSurface } from '../src/surface/moons'
import { whole, type Slices } from '../src/surface/slices'
import type { PlanetClass } from '../src/systems/types'
import { generateSystem } from '../src/systems'
import { habitabilityOf } from '../src/systems/habitability'
import { NEUTRAL_LOOK } from '../src/surface/look'
import { ALL_CLASSES, classHash, mapHash } from './helpers/surfaceHash'

const CLASSES: readonly PlanetClass[] = ['temperate', 'ocean', 'desert', 'frozen', 'lava', 'super-earth', 'barren', 'gas-giant', 'ice-giant', 'greenhouse', 'icy-ocean']
const LIGHT = { x: 1, y: 0 }

function counted<T>(slices: Slices<T>): { value: T; count: number } {
  let count = 1
  for (let step = slices.next(); ; step = slices.next()) {
    if (step.done === true) {
      return { value: step.value, count }
    }
    count++
  }
}

/* Taken from the code before the maps were cut into slices (e90d0f9), in bun. */
const CLASS_PINS: Record<PlanetClass, number> = {
  lava: 1100149778,
  desert: 3314982155,
  ocean: 63237945,
  temperate: 565389741,
  frozen: 1160313750,
  'super-earth': 1947849708,
  'gas-giant': 859568026,
  'ice-giant': 3149512463,
  barren: 1007362595,
  greenhouse: 2863282671,
  'sub-neptune': 1799351112,
  'hot-jupiter': 859568026,
  'icy-ocean': 1549511926,
}
const MOONS_PIN = 2175377754
const FIELDS_PIN = 3817503785

describe('a world made in slices', () => {
  test('has the ground, climate and paint it had before there were slices, in every class', () => {
    clearSurfaceCache()
    clearClimateCache()
    const { planets } = generateSystem(5)
    expect(Object.fromEntries(ALL_CLASSES.map((cls) => [cls, classHash({ generateSurface, generateClimate }, planets, cls)]))).toEqual(CLASS_PINS)
    const moon = generateSystem(21).planets.flatMap((p) => p.moons)[0]
    expect(mapHash([0, 1, 2, 3].map((i) => moonSurface(moon, i < 2 ? 'temperate' : 'gas-giant', 40 + i, i)))).toBe(MOONS_PIN)
    expect(mapHash([civFieldsOf(generateSurface(planets[0], 'temperate', 77))])).toBe(FIELDS_PIN)
  })

  test('is the world made whole, cell for cell', () => {
    CLASSES.forEach((cls, k) => {
      const planet = generateSystem(5).planets[k % generateSystem(5).planets.length]
      const seed = 4000 + k
      clearSurfaceCache()
      clearClimateCache()
      const surface = generateSurface(planet, cls, seed)
      const climate = generateClimate(surface, planet, 285, 0.3)
      const fields = civFieldsOf(surface)
      clearSurfaceCache()
      clearClimateCache()
      const ground = counted(surfaceSlices(planet, cls, seed))
      expect(ground.count).toBeGreaterThanOrEqual(3)
      expect(ground.value).not.toBe(surface)
      expect(ground.value).toEqual(surface)
      expect(whole(climateSlices(ground.value, planet, 285, 0.3))).toEqual(climate)
      expect(whole(civFieldSlices(ground.value))).toEqual(fields)
    })
  })

  test('goes into the caches the whole one is read from', () => {
    const planet = generateSystem(5).planets[0]
    const surface = whole(surfaceSlices(planet, 'temperate', 77))
    expect(generateSurface(planet, 'temperate', 77)).toBe(surface)
    expect(counted(surfaceSlices(planet, 'temperate', 77)).count).toBe(1)
    const moon = { ...generateSystem(21).planets.flatMap((p) => p.moons)[0] }
    expect(moonSurface(moon, 'temperate', 5, 1)).toBe(whole(moonSlices(moon, 'temperate', 5, 1)))
  })
})

describe('a rig that is not the view\'s own', () => {
  const prepOf = (index: number): RigPrep => {
    const planet = generateSystem(21).planets[index]
    const state = habitabilityOf(planet, 12, null)
    return { planet, cls: state.cls, starSeed: 7, seedIndex: index, tempK: state.tempK }
  }
  const picture = (rig: CloseBodyRig, time: number): Uint8Array => {
    const fb = new Framebuffer(40, 40)
    fb.pixels.fill(0)
    rig.globe.draw(fb, 20, 20, 12, rig.slot, LIGHT, time)
    return fb.pixels
  }

  test('ends with the same picture as one made at once, and does nothing when it may not work', () => {
    clearSurfaceCache()
    clearClimateCache()
    const prep = prepOf(1)
    const slow = new CloseBodyRig()
    for (let k = 0; k < 20; k++) {
      expect(slow.prepare(prep, LIGHT, 3, false, false)).toBe(false)
    }
    expect(slow.ready).toBe(false)
    let frames = 0
    while (!slow.ready) {
      slow.prepare(prep, LIGHT, 3, false)
      frames++
    }
    expect(frames).toBeGreaterThan(1)
    clearSurfaceCache()
    clearClimateCache()
    const quick = new CloseBodyRig()
    quick.prepare(prep, LIGHT, 3)
    expect(slow.day).toEqual(quick.day)
    expect(picture(slow, 3)).toEqual(picture(quick, 3))
  })

  test('keeps its season until the next one is made, and starts on it only when it may work', () => {
    const prep = prepOf(1)
    const rig = new CloseBodyRig()
    rig.prepare(prep, LIGHT, 0)
    const first = seasonBucket(rig.slot.season)
    const later = prep.planet.period * 0.5
    for (let k = 0; k < 40; k++) {
      expect(rig.prepare(prep, LIGHT, later, false, false)).toBe(false)
      expect(rig.owes).toBe(OWES.season)
    }
    expect(seasonBucket(rig.slot.season)).toBe(first)
    let frames = 0
    while (seasonBucket(rig.slot.season) === first && frames < 500) {
      rig.prepare(prep, LIGHT, later, false)
      frames++
    }
    expect(seasonBucket(rig.slot.season)).toBe((first + 4) % 8)
  })

  test('a built one goes on showing what it shows, at no cost, until it may work: a new class, life and a people', () => {
    const prep: RigPrep = { ...prepOf(1), cls: 'temperate', tempK: 285 }
    const changes: RigPrep[] = [
      { ...prep, cls: 'desert', tempK: 330 },
      { ...prep, look: { ...NEUTRAL_LOOK, life: 5, civ: { stage: 3, hue: 4, cover: 0.3, mode: 0, ice: false, colony: false } } },
    ]
    for (const changed of changes) {
      const rig = new CloseBodyRig()
      rig.prepare(prep, LIGHT, 0)
      const { current, climateMap } = rig.slot
      for (let k = 0; k < 40; k++) {
        expect(rig.prepare(changed, LIGHT, 0, false, false)).toBe(false)
        expect(rig.slot.current === current && rig.slot.climateMap === climateMap).toBe(true)
      }
      expect(rig.owes).toBeLessThan(OWES.season)
      for (let k = 0; k < 500 && rig.owes !== OWES.nothing; k++) {
        rig.prepare(changed, LIGHT, 0, false)
      }
      expect(rig.owes).toBe(OWES.nothing)
      expect(rig.slot.climateMap === climateMap).toBe(false)
    }
  })
})
