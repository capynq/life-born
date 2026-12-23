import { afterEach, describe, expect, test } from 'bun:test'
import { Framebuffer } from '../src/render/framebuffer'
import { ALONE, aroundOf, flareAt } from '../src/render/living/around'
import { DeckStorms } from '../src/render/living/deckStorms'
import { angleBetween, boltAt, cellsOf } from '../src/render/living/lightning'
import { BOLT, CELLS } from '../src/render/living/living.constants'
import { meteorAt } from '../src/render/living/meteors'
import { SeaStorms } from '../src/render/living/seaStorms'
import { workOf } from '../src/render/living/vents'
import { PALETTE_RGB } from '../src/render/palette'
import { CloudClock } from '../src/render/relief/cloudClock'
import { setTwinkleStill } from '../src/render/starTime'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { samplePlanet } from '../src/surface'
import { TERRAIN } from '../src/surface/terrain'
import type { SystemSpec } from '../src/systems/types'
import { bare, pictureAt, samePixels, seconds, settled, slotOf, worldOf } from './helpers/livingWorlds'

function stormsOf(slot: PortraitSurface, places = 3): SeaStorms {
  if (slot.current === null) {
    throw new Error('no world')
  }
  return new SeaStorms(slot.current, slot.climateMap ?? undefined, places)
}

afterEach(() => setTwinkleStill(false))

describe('what happens on which world', () => {
  test('warm seas have storms; cold, dry, airless and cloud worlds have none', () => {
    expect(worldOf(slotOf('ocean', 4, {}, 290)).storms).not.toBeNull()
    expect(worldOf(slotOf('temperate', 5, {}, 288)).storms).not.toBeNull()
    expect(worldOf(slotOf('temperate', 5, {}, 230)).storms).toBeNull()
    for (const cls of ['barren', 'lava', 'desert', 'frozen', 'gas-giant', 'ice-giant'] as const) {
      expect(worldOf(slotOf(cls, 3)).storms).toBeNull()
    }
  })

  test('only decks have ovals and lane storms', () => {
    expect(worldOf(slotOf('gas-giant', 3)).deck?.ovals.length).toBeGreaterThan(0)
    expect(worldOf(slotOf('ocean', 4)).deck).toBeNull()
  })

  test('polar lights need air, a star that burns and a world heavy enough for a field', () => {
    const wet = slotOf('temperate', 5, {}, 288, { massEarth: 1 })
    expect(worldOf(wet).polar).toBeGreaterThan(0)
    expect(worldOf(wet, { ...ALONE, alive: false }).polar).toBe(0)
    expect(worldOf(slotOf('temperate', 5, {}, 288, { massEarth: 0.1 })).polar).toBe(0)
    expect(worldOf(slotOf('barren', 4)).polar).toBe(0)
    expect(worldOf(slotOf('gas-giant', 3)).polar).toBeGreaterThan(0)
  })

  test('a young star blows harder than an old one', () => {
    const at = (age: number): number => worldOf(slotOf('temperate', 5, { age }, 288, { massEarth: 1 })).polar
    expect(at(60)).toBeGreaterThan(at(1000))
    expect(at(1000)).toBeGreaterThan(at(4000))
  })

  test('volcanoes stand on lava, young and squeezed worlds and on no calm one', () => {
    expect(worldOf(slotOf('lava', 2)).vents.length).toBe(2)
    expect(worldOf(slotOf('temperate', 5, { age: 1000 })).vents.length).toBe(0)
    const young = worldOf(slotOf('temperate', 5, { age: 100 })).vents.length
    expect(young).toBeGreaterThan(0)
    expect(young).toBeLessThanOrEqual(2)
    expect(worldOf(slotOf('temperate', 5, { age: 1000 }), { ...ALONE, squeezed: true }).vents.length).toBeGreaterThan(0)
    expect(worldOf(slotOf('gas-giant', 3, { age: 100 })).vents.length).toBe(0)
  })

  test('a volcano stands on land and is quiet for part of its time', () => {
    const slot = slotOf('temperate', 5, { age: 100 })
    const [vent] = worldOf(slot).vents
    const { cols, rows, terrain } = slot.current ?? { cols: 0, rows: 0, terrain: new Uint8Array() }
    const cell = Math.floor((0.5 - vent.lat / Math.PI) * rows) * cols + Math.floor((vent.lon / (2 * Math.PI) + 0.5) * cols)
    expect([TERRAIN.deepWater, TERRAIN.shallowWater]).not.toContain(terrain[cell])
    const work = seconds(0, 400, 1).map((s) => workOf(vent, s))
    expect(Math.max(...work)).toBe(1)
    expect(work.filter((w) => w === 0).length).toBeGreaterThan(80)
  })

  test('meteors fall where there is air, more often while a world is young or has a belt', () => {
    const calm = worldOf(slotOf('temperate', 5, { age: 1000 })).meteorS
    expect(calm).toBeGreaterThan(15)
    expect(worldOf(slotOf('temperate', 5, { age: 100 })).meteorS).toBeLessThan(calm)
    expect(worldOf(slotOf('temperate', 5, { age: 1000 }), { ...ALONE, belt: true }).meteorS).toBeLessThan(calm)
    expect(worldOf(slotOf('barren', 4)).meteorS).toBe(0)
  })

  test('a heavy neighbour close to the star squeezes a world', () => {
    const near = { ...samplePlanet('temperate', 1), x: 0.1, massEarth: 1 }
    const heavy = { ...near, index: 1, x: 0.14, massEarth: 40 }
    const spec: SystemSpec = { designation: 'x', planets: [near, heavy], belts: [{ kind: 'asteroid', x0: 1, x1: 2, count: 3 }] }
    expect(aroundOf(7, true, spec, near)).toEqual({ starId: 7, alive: true, belt: true, squeezed: true })
    expect(aroundOf(7, true, { ...spec, planets: [near, { ...heavy, x: 0.4 }] }, near).squeezed).toBe(false)
    expect(aroundOf(7, true, spec, heavy).squeezed).toBe(false)
  })
})

describe('storms', () => {
  test('are the same for the same seed and clock, whatever was asked before', () => {
    const a = stormsOf(slotOf('ocean', 8))
    const b = stormsOf(slotOf('ocean', 8))
    seconds(0, 900, 37).forEach((s) => a.at(s))
    for (const s of [900, 44, 3111]) {
      expect(JSON.stringify(a.at(s))).toBe(JSON.stringify(b.at(s)))
    }
    expect(JSON.stringify(stormsOf(slotOf('ocean', 4)).at(60))).not.toBe(JSON.stringify(b.at(60)))
  })

  test('begin at nothing over warm water, move smoothly and end at nothing', () => {
    const slot = slotOf('ocean', 8)
    const storms = stormsOf(slot)
    const last = new Map<number, { lon: number; lat: number; power: number }>()
    const seen = new Set<number>()
    for (const s of seconds(0, 1500, 0.5)) {
      const now = new Map(storms.at(s).map((o) => [o.key, { lon: o.lon, lat: o.lat, power: o.power }]))
      for (const [key, o] of now) {
        const before = last.get(key)
        if (before !== undefined) {
          expect(Math.abs(o.power - before.power)).toBeLessThan(0.05)
          expect(angleBetween(o.lon, o.lat, before.lon, before.lat)).toBeLessThan(0.02)
        }
        seen.add(key)
      }
      last.clear()
      now.forEach((o, key) => last.set(key, o))
    }
    expect(seen.size).toBeGreaterThan(4)
  })

  test('weaken over land', () => {
    const slot = slotOf('temperate', 5)
    const surface = slot.current
    if (surface === null) {
      throw new Error('no world')
    }
    const dry = { ...surface, terrain: surface.terrain.map(() => TERRAIN.shallowWater as number) as Uint8Array }
    const whole = (s: SeaStorms): number => seconds(0, 3000, 5).reduce((sum, at) => sum + s.at(at).reduce((p, o) => p + o.power, 0), 0)
    expect(whole(new SeaStorms(dry, undefined, 2))).toBeGreaterThan(whole(new SeaStorms(surface, undefined, 2)) * 1.2)
  })

  test('the young storms of a giant keep clear of its ovals', () => {
    const { current } = slotOf('gas-giant', 3)
    if (current === null) {
      throw new Error('no world')
    }
    const deck = new DeckStorms(current)
    let count = 0
    for (const s of seconds(0, 2000, 9)) {
      for (const spot of deck.at(s)) {
        count++
        deck.ovals.forEach((o) => expect(Math.abs(spot.lat - o.lat)).toBeGreaterThan(o.r))
      }
    }
    expect(count).toBeGreaterThan(50)
  })
})

describe('lightning', () => {
  test('a flash only fades once it is up', () => {
    let before = 0
    for (const s of seconds(0, 60, 0.005)) {
      const { level } = boltAt(4242, s)
      expect(before > 0 && level > before && level - before < 0.3).toBe(false)
      before = level
    }
  })

  test('places stand far enough apart to be places of their own, and a flash is small', () => {
    for (const seed of [1, 77, 4021]) {
      const cells = cellsOf(seed)
      expect(cells.length).toBeGreaterThan(6)
      cells.forEach((a, k) => cells.slice(k + 1).forEach((b) => expect(angleBetween(a.lon, a.lat, b.lon, b.lat)).toBeGreaterThan(CELLS.apart)))
    }
    expect(BOLT.mostPx).toBeLessThan(16)
    expect(2 * (BOLT.from + BOLT.more)).toBeLessThan(CELLS.apart)
  })
})

test('a meteor falls now and then, lasts a moment and is the same for the same seed', () => {
  const falls = seconds(0, 2200, 0.1).filter((s) => meteorAt(9, s, 22) !== null)
  expect(falls.length / 10 / 0.55).toBeGreaterThan(80)
  expect(falls.length / 10 / 0.55).toBeLessThan(120)
  expect(meteorAt(9, falls[3], 22)).toEqual(meteorAt(9, falls[3], 22))
})

test('only a cool star has flares to be felt', () => {
  const felt = (tone: number): number => Math.max(...seconds(0, 60, 0.2).map((s) => flareAt(12, tone, s)))
  expect(felt(0.2)).toBeGreaterThan(0.9)
  expect(felt(0.9)).toBe(0)
  expect(flareAt(-1, 0.2, 5)).toBe(0)
})

describe('on the globe', () => {
  test('two globes of one world show the same at the same moment, and it moves on with the clock', () => {
    const slot = slotOf('ocean', 8)
    const a = settled(slot)
    const b = settled(slotOf('ocean', 8))
    pictureAt(a, slot, 12)
    expect(samePixels(pictureAt(a, slot, 64), pictureAt(b, slot, 64))).toBe(true)
    expect(samePixels(pictureAt(a, slot, 64), pictureAt(a, slot, 64.3))).toBe(false)
  })

  test('a pause holds it, and so does reduced motion', () => {
    const clock = new CloudClock()
    clock.step(1, 1, false)
    clock.step(2, 1.05, false)
    const { turns } = clock
    clock.step(2, 1.1, false)
    clock.step(3, 1.15, true)
    expect(clock.turns).toBe(turns)
  })

  test('under reduced motion nothing flashes or falls', () => {
    const slot = slotOf('ocean', 8)
    const globe = settled(slot)
    const lit = (fb: Framebuffer, plain: Framebuffer): number => fb.emissive.reduce((n, v, i) => n + (i % 3 === 2 && v > plain.emissive[i] + 0.12 ? 1 : 0), 0)
    const plain = bare(slot)
    const flashes = (): number => seconds(60, 72, 0.2).reduce((n, s) => n + lit(pictureAt(globe, slot, s), pictureAt(plain, slot, s)), 0)
    expect(flashes()).toBeGreaterThan(0)
    setTwinkleStill(true)
    expect(flashes()).toBe(0)
  })

  test('no flash lights more than a small part of the disc', () => {
    const slot = slotOf('gas-giant', 6)
    const globe = settled(slot)
    const plain = bare(slot)
    let most = 0
    for (const s of seconds(40, 60, 0.15)) {
      const fb = pictureAt(globe, slot, s)
      const without = pictureAt(plain, slot, s)
      let bright = 0
      fb.emissive.forEach((v, i) => {
        bright += i % 3 === 2 && v > without.emissive[i] + 0.12 ? 1 : 0
      })
      most = Math.max(most, bright)
    }
    expect(most).toBeLessThan(0.03 * Math.PI * 90 * 90)
  })

  test('a globe adrift, one sampled for its colours and a tiny one show nothing of it', () => {
    const slot = slotOf('gas-giant', 3)
    const globe = settled(slot)
    const plain = bare(slot)
    expect(samePixels(pictureAt(globe, slot, 50, { ambient: 0.18 }), pictureAt(plain, slot, 50, { ambient: 0.18 }))).toBe(true)
    expect(samePixels(pictureAt(globe, slot, 50, { sample: true }), pictureAt(plain, slot, 50, { sample: true }))).toBe(true)
    expect(samePixels(pictureAt(globe, slot, 50, {}, 6), pictureAt(plain, slot, 50, {}, 6))).toBe(true)
    expect(samePixels(pictureAt(globe, slot, 50), pictureAt(plain, slot, 50))).toBe(false)
  })

  test('with the clouds put away there are no storms and no lightning', () => {
    const slot = slotOf('ocean', 8, {}, 288, { massEarth: 0.1 })
    const globe = settled(slot)
    const plain = bare(slot)
    const changed = (options: { clouds?: boolean }): number =>
      seconds(0, 300, 20).reduce((sum, s) => {
        const [a, b] = [pictureAt(globe, slot, s, options), pictureAt(plain, slot, s, options)]
        return sum + a.pixels.reduce((n, v, i) => n + (v === b.pixels[i] ? 0 : 1), 0)
      }, 0)
    expect(changed({})).toBeGreaterThan(1000)
    expect(changed({ clouds: false })).toBeLessThan(40)
  })

  test('its lights stay dimmer than the lights of towns', () => {
    const slot = slotOf('temperate', 5, { age: 60 }, 288, { massEarth: 1 })
    const globe = settled(slot)
    const plain = bare(slot)
    const luma = (r: number, g: number, b: number): number => 0.3 * r + 0.59 * g + 0.11 * b
    for (const s of seconds(20, 24, 1)) {
      const [a, b] = [pictureAt(globe, slot, s), pictureAt(plain, slot, s)]
      a.pixels.forEach((ink, i) => {
        if (ink !== b.pixels[i] && b.pixels[i] <= 2) {
          expect(luma(PALETTE_RGB[ink * 3], PALETTE_RGB[ink * 3 + 1], PALETTE_RGB[ink * 3 + 2])).toBeLessThan(170)
        }
      })
    }
  })
})
