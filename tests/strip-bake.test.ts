import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { Framebuffer } from '../src/render/framebuffer'
import { drawGlobe } from '../src/render/globe'
import { morphBook } from '../src/render/morphBook'
import { C } from '../src/render/palette'
import { cloudClock } from '../src/render/relief/cloudClock'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { axialTiltRad, planetSeed } from '../src/surface'
import { clearClimateCache } from '../src/surface/climate'
import { clearSurfaceCache } from '../src/surface/generate'
import { planetState } from '../src/systems/classify'
import { starSystemSeed, systemOfStar } from '../src/systems/seed'
import type { PlanetSpec, PlanetState } from '../src/systems/types'
import { PlanetStrip, SLOT_ART_SIZE, UpgradeSchedule, type StripSystem } from '../src/ui/planetStrip'

const WORLD = 12345
const OCEAN = 2
const FRAME_LIMIT = 4000
const globals = globalThis as { document?: unknown; requestAnimationFrame?: unknown }
const real = { document: globals.document, requestAnimationFrame: globals.requestAnimationFrame }
const queue: (() => void)[] = []

const context = (): unknown => ({ putImageData: () => undefined, drawImage: () => undefined, fillRect: () => undefined, createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) })
const node = (): unknown => ({ hidden: false, textContent: '', innerHTML: '', className: '', width: 0, height: 0, dataset: {}, style: { setProperty: () => undefined }, classList: { add: () => undefined, remove: () => undefined, toggle: () => undefined }, setAttribute: () => undefined, removeAttribute: () => undefined, addEventListener: () => undefined, append: () => undefined, matches: () => false, getContext: context })

const bookAsWas = { ...morphBook }
beforeAll(() => {
  globals.document = { createElement: node }
  globals.requestAnimationFrame = (run: () => void): number => queue.push(run)
})
afterAll(() => {
  Object.assign(globals, real)
  Object.assign(morphBook, bookAsWas)
})
beforeEach(() => {
  queue.length = 0
  clearSurfaceCache()
  clearClimateCache()
  morphBook.clear()
})

function systemOf(id: number, picks?: readonly number[]): StripSystem {
  const spec = systemOfStar(WORLD, id)
  const planets = picks === undefined ? spec.planets : picks.map((k) => spec.planets[k])
  return { key: id, starSeed: starSystemSeed(WORLD, id), planets, states: planets.map((p) => planetState(p, 12)) }
}

const warmed = (system: StripSystem, tempK: number): StripSystem => ({ ...system, states: system.states.map((s, i): PlanetState => (i === 0 ? { ...s, tempK } : s)) })
const newStrip = (): PlanetStrip => new PlanetStrip({ hide: () => undefined } as never, () => undefined)
const pictureOf = (strip: PlanetStrip, i: number): string => String(Bun.hash((strip as unknown as { slots: { fb: Framebuffer }[] }).slots[i].fb.pixels))

function frame(): void {
  for (const run of queue.splice(0)) {
    run()
  }
}

function drain(): void {
  for (let n = 0; n < FRAME_LIMIT && queue.length > 0; n++) {
    frame()
  }
  expect(queue.length).toBe(0)
}

/* The same globe made at once, with none of the strip's work over frames. */
function direct(starSeed: number, planet: PlanetSpec, state: PlanetState): string {
  const view = new PortraitSurface()
  const tilt = axialTiltRad(planetSeed(starSeed, planet.index))
  const surface = view.select(planet, state.cls, starSeed, planet.index, Math.round(state.tempK / 5) * 5, 0, tilt)
  const fb = new Framebuffer(SLOT_ART_SIZE, SLOT_ART_SIZE)
  fb.clear(C.void)
  const c = SLOT_ART_SIZE / 2
  drawGlobe(fb, fb.emissive, c, c, c - 0.5, surface, { rotation: 0, lightDir: { x: -1, y: 0 }, clouds: true, gameTime: 0, season: 0, axialTilt: tilt, sky: cloudClock.turns }, view.climateMap ?? undefined)
  return String(Bun.hash(fb.pixels))
}

const directAll = (system: StripSystem): string[] => system.planets.map((p, i) => direct(system.starSeed, p, system.states[i]))
const picturesOf = (strip: PlanetStrip, system: StripSystem): string[] => system.planets.map((_, i) => pictureOf(strip, i))

describe('the strip schedule', () => {
  test('a slot that answers false keeps the turn until it is done', () => {
    const schedule = new UpgradeSchedule()
    schedule.markAll(2)
    const seen: number[] = []
    const upgrade = (index: number): boolean => {
      seen.push(index)
      return seen.length > 2
    }
    while (schedule.step(upgrade)) {}
    expect(seen).toEqual([0, 0, 0, 1])
  })

  test('a slot marked again each time does not starve the others', () => {
    const schedule = new UpgradeSchedule()
    schedule.markAll(3)
    const seen: number[] = []
    for (let n = 0; n < 6; n++) {
      schedule.step((index) => {
        seen.push(index)
        schedule.mark(index)
      })
    }
    expect(seen).toEqual([0, 1, 2, 0, 1, 2])
  })
})

describe('globes made over frames', () => {
  test('every world gets its globe, the same as one made at once', () => {
    const system = systemOf(4)
    const strip = newStrip()
    strip.setSystem(system)
    drain()
    const got = picturesOf(strip, system)
    expect(got).toEqual(directAll(system))
  })

  test('a temperature step on every frame still draws every world', () => {
    const system = systemOf(4, [OCEAN, 4])
    const strip = newStrip()
    strip.setSystem(system)
    const discs = picturesOf(strip, system)
    for (let n = 0; n < 600; n++) {
      strip.setSystem(warmed(system, 200 + 5 * (n % 100)))
      frame()
    }
    picturesOf(strip, system).forEach((picture, i) => expect(picture).not.toBe(discs[i]))
  })

  test('a globe is finished as it was begun, then made again for what the world is now', () => {
    const cool = warmed(systemOf(4, [OCEAN]), 290)
    const cold = warmed(cool, 230)
    const [before, after] = [directAll(cool)[0], directAll(cold)[0]]
    expect(before).not.toBe(after)
    clearSurfaceCache()
    clearClimateCache()
    const strip = newStrip()
    strip.setSystem(cool)
    const disc = pictureOf(strip, 0)
    frame()
    expect(pictureOf(strip, 0)).toBe(disc)
    strip.setSystem(cold)
    let first = disc
    while (first === disc && queue.length > 0) {
      frame()
      first = pictureOf(strip, 0)
    }
    expect(first).toBe(before)
    drain()
    expect(pictureOf(strip, 0)).toBe(after)
  })

  test('a look that changed while a globe was made stays the newest one in the morph book', () => {
    const system = systemOf(4, [OCEAN])
    const key = `g:${planetSeed(system.starSeed, system.planets[0].index)}`
    const strip = newStrip()
    const slot = (): { job: unknown } => (strip as unknown as { slots: { job: unknown }[] }).slots[0]
    let now = 0
    const tick = (): void => morphBook.tick((now += 250), false)
    tick()
    strip.setSystem(system)
    drain()
    for (let n = 0; n < 6; n++) {
      tick()
      strip.setSystem(system)
    }
    strip.setSystem({ ...system, life: [4] })
    expect(morphBook.peek(key)?.to.life).toBe(4)
    frame()
    expect(slot().job).not.toBeNull()
    strip.setSystem({ ...system, life: [2] })
    while (slot().job !== null && queue.length > 0) {
      frame()
    }
    expect(morphBook.peek(key)?.to.life).toBe(2)
  })

  test('another star picked while a globe is made draws only the new system', () => {
    const old = systemOf(4, [OCEAN])
    const next = systemOf(5)
    const strip = newStrip()
    strip.setSystem(old)
    const disc = pictureOf(strip, 0)
    frame()
    expect(pictureOf(strip, 0)).toBe(disc)
    strip.setSystem(next)
    const seen = [picturesOf(strip, next)]
    while (queue.length > 0 && seen.length < FRAME_LIMIT) {
      frame()
      seen.push(picturesOf(strip, next))
    }
    const globes = directAll(next)
    next.planets.forEach((_, i) => expect(new Set(seen.map((frameOf) => frameOf[i]))).toEqual(new Set([seen[0][i], globes[i]])))
  })
})
