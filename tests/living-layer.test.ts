import { afterEach, describe, expect, test } from 'bun:test'
import { blankShading } from '../src/render/closeGlobeShade'
import { DeckStorms } from '../src/render/living/deckStorms'
import { boltAt, Lightning, type Thunder } from '../src/render/living/lightning'
import type { LivingFrame } from '../src/render/living/livingFrame'
import { StormEase } from '../src/render/living/stormEase'
import type { SeaStorm } from '../src/render/living/seaStorms'
import { cloudClock } from '../src/render/relief/cloudClock'
import { SKY_TURN_S } from '../src/render/relief/cloud.constants'
import { setTwinkleStill } from '../src/render/starTime'
import { BIOME } from '../src/surface/biomes'
import type { PortraitSurface } from '../src/render/surfaceSlot'
import { bare, pictureAt, pixelsApart, seconds, settled, slotOf, worldOf } from './helpers/livingWorlds'

const R = 90
const { turns } = cloudClock

afterEach(() => {
  setTwinkleStill(false)
  cloudClock.turns = turns
})

const lavaOf = (): PortraitSurface => slotOf('lava', 5, { age: 60 }, undefined, { massEarth: 1 })
const wetOf = (tempK = 288): PortraitSurface => slotOf('temperate', 5, { age: 60 }, tempK, { massEarth: 1 })

/* What the layer paints on a world, first drawn there and drawn there after another. */
function afterSwitch(from: PortraitSurface, to: PortraitSurface, s: number, gap: number): { fresh: number; apart: number } {
  const direct = pictureAt(settled(to), to, s)
  const switched = settled(from)
  pictureAt(switched, from, s - gap)
  switched.settle(to, R)
  return { fresh: pixelsApart(direct, pictureAt(bare(to), to, s)), apart: pixelsApart(direct, pictureAt(switched, to, s)) }
}

describe('from one world to another', () => {
  for (const [name, gap, still] of [['in a pause', 0, false], ['under reduced motion', 0, true], ['with the clock running', 1 / 60, false]] as const) {
    test(`${name} its weather is there at once`, () => {
      setTwinkleStill(still)
      for (const [from, to, s] of [[slotOf('ocean', 8), wetOf(), 100], [slotOf('temperate', 8), lavaOf(), 50], [slotOf('gas-giant', 6), slotOf('ocean', 8), 100]] as const) {
        const { fresh, apart } = afterSwitch(from, to, s, gap)
        expect(fresh).toBeGreaterThan(200)
        expect(apart).toBe(0)
      }
    })
  }

  test('part way through a change of its surface it never shows the weather of the world before', () => {
    const from = slotOf('ocean', 8)
    const to = wetOf()
    const globe = settled(from)
    pictureAt(globe, from, 100)
    globe.settle(to, R)
    const { climateMap: climate, current: surface } = to
    if (climate === null || surface === null) {
      throw new Error('no world')
    }
    const side = { surface, climate }
    const mix = { a: side, b: side, toB: new Uint8Array(surface.cols * surface.rows) }
    const mid = Object.create(to, { climateMap: { value: { ...climate, mix } } }) as PortraitSurface
    expect(pixelsApart(pictureAt(globe, mid, 100), pictureAt(bare(to), mid, 100))).toBe(0)
  })
})

describe('a pause', () => {
  test('holds the weather as it is, however often it is drawn', () => {
    const slot = slotOf('ocean', 8)
    const globe = settled(slot)
    seconds(98, 100, 0.1).forEach((s) => pictureAt(globe, slot, s))
    const held = pictureAt(globe, slot, 100)
    for (let k = 0; k < 5; k++) {
      expect(pixelsApart(pictureAt(globe, slot, 100), held)).toBe(0)
    }
  })

  test('shows a change of the seas that comes in it whole', () => {
    const cold = wetOf(240)
    const warm = wetOf(265)
    const globe = settled(cold)
    pictureAt(globe, cold, 100)
    globe.settle(warm, R)
    expect(pixelsApart(pictureAt(globe, warm, 100), pictureAt(settled(warm), warm, 100))).toBe(0)
  })
})

describe('storms and ice', () => {
  for (const cls of ['temperate', 'ocean'] as const) {
    test(`${cls} worlds have storms where their sea is open and none where it is frozen`, () => {
      for (const index of [3, 5, 8]) {
        expect(worldOf(slotOf(cls, index, {}, 240)).storms).toBeNull()
        for (const tempK of [250, 265]) {
          const slot = slotOf(cls, index, {}, tempK)
          const { storms } = worldOf(slot)
          const { climateMap: climate, current: surface } = slot
          if (storms === null || climate === null || surface === null) {
            throw new Error(`no storms at ${tempK} K`)
          }
          let strong = 0
          let over = 0
          let onIce = 0
          for (const s of seconds(0, 3000, 5)) {
            for (const { lon, lat, power } of storms.at(s)) {
              const turnsOf = lon / (2 * Math.PI) + 0.5
              const cell = Math.floor((0.5 - lat / Math.PI) * surface.rows) * surface.cols + Math.floor((turnsOf - Math.floor(turnsOf)) * surface.cols)
              over++
              strong += power > 0.5 ? 1 : 0
              onIce += climate.biome[cell] === BIOME.seaIce || climate.biome[cell] === BIOME.iceSheet ? 1 : 0
            }
          }
          expect(strong).toBeGreaterThan(5)
          expect(onIce / over).toBeLessThan(0.002)
        }
      }
    })
  }

  test('the order in which its temperatures were seen makes no difference', () => {
    const slots = new Map([240, 260, 265].map((tempK) => [tempK, wetOf(tempK)]))
    const slotAt = (tempK: number): PortraitSurface => slots.get(tempK) as PortraitSurface
    for (const order of [[240, 260, 265], [265, 260, 240], [260, 240, 265], [265, 240, 260]]) {
      const last = slotAt(order[2])
      const globe = settled(slotAt(order[0]))
      order.forEach((tempK, k) => {
        globe.settle(slotAt(tempK), R)
        pictureAt(globe, slotAt(tempK), 80 + k)
      })
      seconds(83, 100, 1 / 4).forEach((s) => pictureAt(globe, last, s))
      expect(pixelsApart(pictureAt(globe, last, 100), pictureAt(settled(last), last, 100))).toBe(0)
    }
  })

  test('a storm its seas no longer feed dies away where it was, and no storm leaps in strength', () => {
    const ease = new StormEase()
    const storm: SeaStorm = { key: 4, lon: 1, lat: 0.3, power: 0.8, size: 0.2, r: 0.18, age: 90 }
    expect(ease.at(10, [storm])[0].power).toBe(0.8)
    let before = 0.8
    for (const s of seconds(10.1, 16, 0.1)) {
      const now = ease.at(s, []).find((o) => o.key === 4)
      expect(now?.lon ?? 1).toBe(1)
      expect(before - (now?.power ?? 0)).toBeGreaterThan(-1e-9)
      expect(before - (now?.power ?? 0)).toBeLessThan(0.03)
      before = now?.power ?? 0
    }
    expect(before).toBe(0)
    expect(ease.at(16.1, [storm])[0].power).toBeLessThan(0.05)
  })
})

test('a giant looked at after a reload has the spots of one that ran on', () => {
  for (const index of [3, 6, 7, 9]) {
    const slot = slotOf('gas-giant', index)
    const { current } = slot
    if (current === null) {
      throw new Error('no world')
    }
    const ranOn = new DeckStorms(current)
    for (const s of seconds(0, 1500, 7)) {
      expect(ranOn.at(s)).toEqual(new DeckStorms(current).at(s))
    }
  }
})

describe('the lightning of a whole globe', () => {
  /* Many thunderclouds side by side on a night side, all of them in view. */
  const clouds: Thunder[] = Array.from({ length: 12 }, (_, k) => ({ key: 1000 + k, lon: Math.PI / 2 - 0.5 + 0.09 * k, lat: 0.3 * Math.sin(k), wide: 0.08, tall: 0.08 }))
  const night = { s: Object.assign(blankShading(), { R: 100, viewCt: 1, viewSt: 0, rotTurns: 0, lx: 0, ly: 0, lz: -1 }), seconds: 0 } as LivingFrame

  test('begins at most three flashes in any second, however many storms stand side by side', () => {
    let all = 0
    const places = new Set<number>()
    for (let seed = 1; seed <= 40; seed++) {
      const lightning = new Lightning()
      const begins: number[] = []
      let before = ''
      for (const s of seconds(0, 90, 0.01)) {
        night.seconds = s
        const flash = lightning.at(night, seed * 7919, () => clouds)
        const now = flash === null ? '' : `${flash.bolt.key} ${flash.cloud.key}`
        if (now !== '' && now !== before) {
          begins.push(s)
          places.add(flash?.cloud.key ?? 0)
        }
        before = now
      }
      begins.forEach((s, k) => expect(k < 3 ? 1.1 : s - begins[k - 3]).toBeGreaterThan(1))
      all += begins.length
    }
    expect(all).toBeGreaterThan(500)
    expect(places.size).toBe(clouds.length)
  })

  test('a flash stays in its cloud to its end, whatever else comes into view', () => {
    const lightning = new Lightning()
    const first = seconds(0, 60, 0.01).find((s) => boltAt(7919, s).level > 0) ?? 0
    night.seconds = first
    const from = lightning.at(night, 7919, () => clouds.slice(0, 3))
    night.seconds = first + 0.1
    expect(from).not.toBeNull()
    expect(lightning.at(night, 7919, () => clouds)?.cloud.key).toBe(from?.cloud.key as number)
  })
})

describe('a picture made again only when something in it moves', () => {
  const stepsOver = (slot: PortraitSurface, span = 30): number => {
    const globe = settled(slot)
    const { living } = globe
    const seen = new Set<number>()
    for (const s of seconds(200, 200 + span, 0.05)) {
      cloudClock.turns = s / SKY_TURN_S
      pictureAt(globe, slot, s)
      seen.add(living?.stepNow() ?? 0)
    }
    return seen.size
  }

  test('a bare small world never moves on, and stormy seas do', () => {
    expect(stepsOver(slotOf('barren', 4, {}, undefined, { massEarth: 0.05 }))).toBe(1)
    expect(stepsOver(slotOf('ocean', 8))).toBeGreaterThan(30)
  })

  test('it holds still under reduced motion', () => {
    setTwinkleStill(true)
    expect(stepsOver(slotOf('ocean', 8))).toBe(1)
  })

  test('a meteor alone moves it on', () => {
    const slot = slotOf('frozen', 3, {}, undefined, { massEarth: 0.1 })
    const { polar, meteorS } = worldOf(slot)
    expect(polar).toBe(0)
    expect(meteorS).toBeGreaterThan(0)
    expect(stepsOver(slot, 300)).toBeGreaterThan(5)
  })
})
