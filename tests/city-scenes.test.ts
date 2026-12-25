import { afterEach, describe, expect, test } from 'bun:test'
import { WORLD_CITY_NAMES, WORLD_CLASS_CODES, WORLD_REGION_COLUMNS } from '../src/features/worlds/frame'
import { inputsOfKey } from '../src/features/worlds/script'
import { SCENES_KEPT } from '../src/app/citySurface.constants'
import { CityScenes } from '../src/app/cityScenes'
import { CitySurface, placedOn } from '../src/app/citySurface'
import { yearOn } from '../src/app/citySurfaceRules'
import { landKeyOfRow } from '../src/app/worldLands'
import { frameFor } from '../src/render/closer/frame'
import { sampleCity } from '../src/render/closer/sample'
import type { TownGuide } from '../src/render/closer/bake/guide'
import { layLots, makeLayers, RING } from '../src/render/closer/layers'
import { fairLight, shotOf, townHere } from '../src/render/closer/scene/townHere'
import { CAUSE, VIEW_H, VIEW_W, type CloserCity } from '../src/render/closer/types'
import { buildWorldMap } from '../src/render/worldMap'
import { ERA, PURPOSE, WORLD } from '../src/systems/world/config'
import { landOfInputs } from '../src/systems/world/globeLand'
import type { WorldDetail } from '../src/worker/worldTables'
import type { Fault } from '../src/worker/fault'
import { HandLine } from './helpers/city/handLine'

/* The page's side of the city view (LB-149): which town a city is, the page from the click to the picture, and a real dead world. */
const DAY = fairLight(0)
const apart = (a: Uint32Array, b: Uint32Array): number => a.filter((v, i) => v !== b[i]).length

describe('the towns kept', () => {
  const town = sampleCity(0, ERA.industrial, PURPOSE.port)
  const kept = () => {
    const line = new HandLine()
    const told: Fault[] = []
    return { line, told, scenes: new CityScenes(() => line, (f) => told.push(f)) }
  }

  test('a city that becomes a capital, or takes up another trade, stays the same town, also after a reload', () => {
    const { scenes } = kept()
    const first = scenes.of(town)
    for (let purpose = 0; purpose <= 8; purpose++) {
      expect(scenes.of({ ...town, purpose, capital: purpose === 0 })).toBe(first)
    }
    const { scenes: anew } = kept()
    expect(anew.of({ ...town, purpose: PURPOSE.mining }).key).toEqual(first.key)
    expect(anew.of({ ...town, purpose: PURPOSE.fortress }).key.port).toBe(true)
    expect(anew.of({ ...town, origin: PURPOSE.mining }).key.port).toBe(false)
  })

  test('land made anew by warmth or water gives a town anew, and the same land read again does not', () => {
    const { scenes } = kept()
    const first = scenes.of(town)
    expect(scenes.of({ ...town, site: { ...town.site, water: town.site.water.slice() } })).toBe(first)
    for (const field of ['water', 'rough', 'river', 'cold', 'sand', 'shallow', 'biome', 'down'] as const) {
      const cells = town.site[field].slice()
      cells[17] = cells[17] === 0 ? 1 : 0
      expect(scenes.of({ ...town, site: { ...town.site, [field]: cells } })).not.toBe(first)
    }
  })

  test('the last towns looked at are kept, and the one longest unseen goes', () => {
    const { scenes, line } = kept()
    const towns = Array.from({ length: SCENES_KEPT + 1 }, (_, k) => ({ ...town, seed: 100 + k }))
    const made = towns.slice(0, SCENES_KEPT).map((c) => scenes.of(c))
    expect(scenes.of(towns[0])).toBe(made[0])
    scenes.of(towns[SCENES_KEPT])
    expect(scenes.of(towns[0])).toBe(made[0])
    expect(scenes.of(towns[1])).not.toBe(made[1])
    expect(line.sent.length).toBe(SCENES_KEPT + 2)
  })

  test('a bake that fails is told to the page with its cause, and one that does not is not', () => {
    const { scenes, line, told } = kept()
    scenes.of(town)
    line.fill()
    expect(told).toEqual([])
    scenes.of({ ...town, seed: 5 })
    line.fail()
    expect(told.length).toBe(1)
    expect(told[0]).toMatchObject({ where: 'page', stack: 'a fault of the test' })
  })

  test('a picture baked for another size of the window keeps the town in its place', () => {
    const [a, b] = [frameFor({ w: 1280, h: 800, dpr: 1 }, 200, 120), frameFor({ w: 1440, h: 860, dpr: 1 }, 200, 120)]
    expect(placedOn(b, b.frame)).toBe(b)
    const old = placedOn(b, a.frame)
    expect(old.left + (a.frame.ox + 200) * old.scale).toBeCloseTo(b.left + (b.frame.ox + 200) * b.scale, 9)
    expect(old.top + (a.frame.oy + 120) * old.scale).toBeCloseTo(b.top + (b.frame.oy + 120) * b.scale, 9)
  })
})

/* The world and the city of the owner's save that gave no picture: civ 32, city 93, Port Brezina. Its people ended 268 million years before the save, and only ruins stand. */
const NOW = 12587661594
const DIED = 12587319746
const ROW = { civ: 32, sysId: 11390, host: 11390, slot: 1, stage: 6, era: 6, year: 12573244206, countries: 0, cities: 0, ruins: 64, wars: 0, capital: -1, largest: 0, pop: 0, cls: WORLD_CLASS_CODES.indexOf('ocean'), bits: 1, tempK: 250, ended: DIED, next: -1, prev: -1, fallYear: -1, fallEra: -1, rec: 32 }
const CITY = { id: 93, region: 35, founded: 12198239106, diedAt: DIED, country: 23, purpose: 0, origin: 2, size: 205.46554233205148, peak: 205.46554233205148, eraFounded: 2, eraNow: 6, cause: 3, low: 0, builtOver: -1 }

/* The few parts of a page the picture needs. */
function fakePage(): { images: Uint32Array[]; element: Element; place: () => string; undo: () => void } {
  const images: Uint32Array[] = []
  const styles: { transform?: string }[] = []
  const make = () => ({
    style: styles[styles.push({}) - 1],
    dataset: {},
    classList: { add: () => undefined },
    hidden: false,
    addEventListener: () => undefined,
    setAttribute: () => undefined,
    append: () => undefined,
    getContext: () => ({
      createImageData: (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
      putImageData: (image: { data: Uint8ClampedArray }) => images.push(new Uint32Array(image.data.slice().buffer)),
    }),
  })
  const g = globalThis as { document?: unknown }
  const had = 'document' in g
  const before = g.document
  g.document = { createElement: make, querySelector: () => null, getElementById: () => null, body: make() }
  return {
    images,
    place: () => styles.map((s) => s.transform ?? '').join(''),
    element: { after: () => undefined } as never,
    undo: () => {
      if (had) {
        g.document = before
      } else {
        delete g.document
      }
    },
  }
}

describe('Port Brezina, city 93 of civ 32', () => {
  let undo = (): void => undefined
  afterEach(() => undo())

  function page(line: HandLine) {
    const row = { ...ROW }
    const key = landKeyOfRow(2, ROW)
    expect(key).toEqual({ sysId: 11390, slot: 1, seed: 3169412140, cls: 'ocean', wet: 1, bare: 0, tempK: 250, under: 0 })
    const land = landOfInputs(inputsOfKey(2, key), false)
    const regions = new Float64Array(WORLD.regions * WORLD_REGION_COLUMNS)
    for (let r = 0; r < WORLD.regions; r++) {
      regions.set([65535, 65535, 0, 0, 65535, -1, -1, -1], r * WORLD_REGION_COLUMNS)
    }
    const none = new Float64Array(0)
    const cities = Float64Array.from(WORLD_CITY_NAMES.map((name) => (CITY as Record<string, number>)[name] ?? -1))
    const detail: WorldDetail = { civ: 32, regions, countries: none, cities, wars: none, log: none }
    const map = buildWorldMap({ civ: 32, rec: 32, seed: land.seed, era: ROW.era, stage: ROW.stage, regions, countries: none, cities, wars: none, fadeYear: NOW } as Parameters<typeof buildWorldMap>[0], land)
    const cell = map.towns.find((t) => t.region === CITY.region)?.cell ?? -1
    expect(cell).toBeGreaterThanOrEqual(0)
    const globe = {
      cellOnScreen: (c: number, _c: number, _r: number, out: { x: number; y: number; front: boolean; lit: number }) => Object.assign(out, c === cell ? { x: 200, y: 150, front: true, lit: 0.8 } : { x: 20, y: 20, front: true, lit: 0.8 }),
      shownTurns: 0.25,
    }
    const fake = fakePage()
    undo = fake.undo
    const view = { w: 1280, h: 800, dpr: 1 }
    const surface = new CitySurface({
      seed: 2,
      camera: { zoom: 100, maxZoom: 100 },
      views: { mapOf: () => map, detailOf: () => detail, snapshotsOf: () => null, lookBack: () => undefined, watch: { rowOf: () => row, detailStamp: 1 }, currentView: 'cities', war: null, civYear: NOW } as never,
      placeOf: (_s, slot) => ({ sysId: 11390, slot }),
      running: () => true,
      line: () => line,
      mount: () => fake.element,
      viewport: () => view,
    })
    surface.bind({
      subject: () => ({ starId: 7, planetIndex: 1, moonIndex: null }) as never,
      inLock: () => true,
      shown: { starId: 7, planetIndex: 1, moonIndex: -1, actors: [{ planetIndex: 1, moonIndex: null, time: 0, rig: { globe, slot: { day: 100, locked: false, tilt: 0.3, orbitSeasonAt: (t: number) => t / 1000, climateMap: null } } }] } as never,
      holdTurn: () => undefined,
    })
    let wall = 0
    const frames = (n: number, answer: 'fill' | 'fail' | 'none' = 'fill'): void => {
      for (let k = 0; k < n; k++) {
        surface.draw((wall += 16))
        while (answer !== 'none' && line.waiting > 0) {
          line[answer]()
        }
      }
    }
    return { surface, frames, view, row, images: fake.images, place: fake.place }
  }

  test('a click goes in, the baker draws its ruins, and they have lain for as long as they have', () => {
    const line = new HandLine()
    const { surface, frames, images } = page(line)
    frames(1)
    expect(surface.click(200, 150)).toBe(true)
    frames(120)
    expect(surface.depth).toBe(1)
    expect(surface.card()?.name).toContain('Port Brezina')
    expect(surface.card()?.facts).toContain('342 kyr')
    expect(new Set(images.at(-1) ?? []).size).toBeGreaterThan(100)
    expect(line.sent.at(-1)?.ask?.town).toMatchObject({ cause: CAUSE.ended })
    expect(line.sent.every((o) => o.key.port)).toBe(true)
  }, 60000)

  test('were it never baked, a plain map stands there; a window drag never leaves the view empty', () => {
    const line = new HandLine()
    const { surface, frames, view, images } = page(line)
    const quiet = console.error
    console.error = () => undefined
    try {
      frames(1)
      surface.click(200, 150)
      frames(120, 'fail')
    } finally {
      console.error = quiet
    }
    expect(images.length).toBeGreaterThan(60)
    expect(new Set(images.at(-1) ?? []).size).toBeGreaterThan(3)
    frames(400)
    const shown = images.length
    expect(new Set(images.at(-1) ?? []).size).toBeGreaterThan(100)
    view.w = 1400
    view.h = 850
    const before = images.at(-1) as Uint32Array
    frames(5, 'none')
    expect(images.length).toBe(shown + 5)
    expect(images.at(-1)?.length).toBe(before.length)
    expect(new Set(images.at(-1) ?? []).size).toBeGreaterThan(100)
    frames(5)
    expect(images.at(-1)?.length).toBeGreaterThan(before.length)
  }, 60000)

  test('when the land grows warm the old picture stays until the new one is made', () => {
    const line = new HandLine()
    const { surface, frames, row, images, place } = page(line)
    frames(1)
    surface.click(200, 150)
    frames(120)
    const [shown, before] = [images.length, images.at(-1) as Uint32Array]
    const places = new Set([place()])
    expect(place()).toContain('translate')
    row.tempK = 330
    for (let k = 0; k < 20; k++) {
      frames(1, 'none')
      places.add(place())
    }
    expect(places.size).toBe(1)
    expect(line.waiting).toBe(1)
    expect(images.length).toBe(shown + 20)
    expect(apart(images.at(-1) as Uint32Array, before) / before.length).toBeLessThan(0.2)
    frames(40)
    expect(images.length).toBe(shown + 60)
    expect(apart(images.at(-1) as Uint32Array, before) / before.length).toBeGreaterThan(0.2)
  }, 60000)

  test('new land whose plan cannot be made leaves the town where it was, as a plain map', () => {
    const line = new HandLine()
    const { surface, frames, row, images, place } = page(line)
    frames(1)
    surface.click(200, 150)
    frames(120)
    const [at, before] = [place(), images.at(-1) as Uint32Array]
    row.tempK = 330
    const quiet = console.error
    console.error = () => undefined
    try {
      frames(20, 'fail')
    } finally {
      console.error = quiet
    }
    expect(apart(images.at(-1) as Uint32Array, before) / before.length).toBeGreaterThan(0.2)
    expect(place()).toBe(at)
  }, 60000)

  test('the year of a living world is its own, and an ended one goes on ageing', () => {
    expect(yearOn(ROW, NOW)).toBe(NOW)
    expect(yearOn({ ...ROW, ended: -1 }, NOW)).toBe(ROW.year)
  })
})

/* What the tests of the older drawing held and still holds. */
describe('what a town shows', () => {
  const luma = (v: number): number => (v & 255) * 0.3 + ((v >> 8) & 255) * 0.59 + ((v >> 16) & 255) * 0.11
  const least = (shots: Uint32Array[]): number => {
    let min = 1
    shots.forEach((a, i) => shots.slice(i + 1).forEach((b) => (min = Math.min(min, apart(a, b) / a.length))))
    return min
  }
  const shot = (era: number, purpose: number, extra: Partial<CloserCity> = {}): Uint32Array => shotOf(sampleCity(0, era, purpose, extra), DAY)

  test('ages and ends of one town look apart, and a town founded with a harbour from one without', () => {
    const ages = least([0, 1, 2, 3, 4, 5, 6, 7].map((era) => shot(era, 0)))
    const ends = least([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((cause) => shot(ERA.industrial, 0, cause === CAUSE.none ? {} : { cause, ruinAge: 1e4 })))
    const harbour = apart(shot(ERA.kingdoms, PURPOSE.port), shot(ERA.kingdoms, PURPOSE.mining)) / (VIEW_W * VIEW_H)
    console.log(`least share of the picture apart: ages ${ages.toFixed(3)}, ends ${ends.toFixed(3)}; with and without a harbour ${harbour.toFixed(3)}`)
    expect(ages).toBeGreaterThan(0.05)
    expect(ends).toBeGreaterThan(0.02)
    expect(harbour).toBeGreaterThan(0.05)
  }, 60000)

  test('the old core stays through every new age', () => {
    for (let era = ERA.kingdoms; era < ERA.mega; era++) {
      const city = sampleCity(0, era, PURPOSE.port)
      const [a, b] = [townHere(city), townHere({ ...city, eraNow: era + 1 })]
      const [ga, gb] = [a.guide as TownGuide, b.guide as TownGuide]
      expect(gb.d).toEqual(ga.d)
      const la = layLots(city, ga, ga, makeLayers(ga.count))
      const lb = layLots({ ...city, eraNow: era + 1 }, gb, gb, makeLayers(gb.count))
      const core = Math.min(RING[ERA.kingdoms], la.now)
      let kept = 0
      for (let k = la.downtown; k < core; k++) {
        kept += la.era[k] === lb.era[k] ? 1 : 0
      }
      expect(kept / Math.max(1, core - la.downtown)).toBeGreaterThanOrEqual(0.4)
    }
  })

  test('by night a town is far darker than by day, with few bright lights', () => {
    for (let family = 0; family < 4; family++) {
      for (const era of [ERA.villages, ERA.industrial, ERA.mega]) {
        const city = sampleCity(family, era, 0)
        const [day, night] = [shotOf(city, DAY), shotOf(city, fairLight(1))]
        const sum = (px: Uint32Array): number => px.reduce((s, v) => s + luma(v), 0)
        expect(sum(night)).toBeLessThan(sum(day) * 0.6)
        expect(night.filter((v) => luma(v) > 150).length / night.length).toBeLessThan(0.06)
      }
    }
  }, 60000)
})
