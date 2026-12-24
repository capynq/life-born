import { beforeEach, describe, expect, test } from 'bun:test'
import { CloseGlobe } from '../src/render/closeGlobe'
import { addDisc, clearDiscs } from '../src/render/craftDiscs'
import { clearCraftMarks, flowMarks } from '../src/render/craftMarks'
import { Framebuffer } from '../src/render/framebuffer'
import { familyOf } from '../src/render/ships/family'
import { groundAt } from '../src/render/stations/ferryWay'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { townSitesOf } from '../src/render/towns/townSites'
import { clearStationMarks, drawStations, forgetStations, stationMarks, type StationHome } from '../src/render/stations/drawStations'
import { groundOf, seatReach, type GroundRig, type StationSeat } from '../src/render/stations/stationHomes'
import { inShadow, joinedAt, stationAt, type Vec } from '../src/render/stations/stationOrbit'
import { stageOf, stationsOf, type StationFacts } from '../src/render/stations/stationRule'
import { nameReach, shownOver, stationPx } from '../src/render/stations/stationSize'
import { docksOf, drawStation, type StationPaint, type StationPose } from '../src/render/stations/stationSprite'
import { FERRIES, STATE, STATION, STATION_WIDTH } from '../src/render/stations/stations.constants'
import { ART_SCALE } from '../src/config'
import { planetSeed, representativeTempK, samplePlanet } from '../src/surface'
import { NEUTRAL_LOOK } from '../src/surface/look'
import type { Climate, Surface } from '../src/surface/types'
import { STAGE } from '../src/systems/civ/config'
import { SystemTags } from '../src/app/systemTags'
import type { WorldLabel } from '../src/app/civMap'
import type { BannerItem, Box } from '../src/ui/civBanners'
import { TAG_LEAD_PX } from '../src/ui/tagPlacement.constants'

/* Stations and their ferries (LB-143). */

const W = 427
const H = 267
const CLOSEST = 27000
const clear = (): boolean => false

const facts = (f: Partial<StationFacts>): StationFacts => ({ stage: STAGE.starfaring, years: 0, age: 0, wealth: 0.5, ring: 0, native: true, ice: false, dark: false, peak: 1, leapt: true, ...f })
const stages = (f: Partial<StationFacts>): number[] => stationsOf(facts(f)).map(stageOf)

describe('which stations a people has', () => {
  test('none before the space age, under the ice, or after an end that never left home', () => {
    expect(stages({ stage: STAGE.worldwide, years: 400 })).toEqual([])
    expect(stages({ stage: STAGE.spacefaring, years: 900, ice: true })).toEqual([])
    expect(stages({ stage: STAGE.ended, leapt: false })).toEqual([])
  })

  test('a hut, then a mast through the space age, however long its wait for the stars', () => {
    expect(stages({ stage: STAGE.spacefaring })).toEqual([STATION.hut])
    expect(stages({ stage: STAGE.spacefaring, years: 700 })).toEqual([STATION.hut])
    expect(stages({ stage: STAGE.spacefaring, years: 900 })).toEqual([STATION.mast])
    expect(stages({ stage: STAGE.spacefaring, years: 1e6 })).toEqual([STATION.mast])
  })

  test('wealth is seen in how many ferries fly, never in the size of a station', () => {
    const [poor, some, usual] = [0, 0.2, 0.5].map((wealth) => stationsOf(facts({ ring: 1, wealth })))
    expect([poor[0].ferries, some[0].ferries, usual[0].ferries]).toEqual([1, 2, 3])
    expect([poor[0].grown, some[0].grown]).toEqual([usual[0].grown, usual[0].grown])
  })

  test('a wheel at the leap, a port and a city as its ring grows, the one before beside it', () => {
    expect(stages({ ring: 0 })).toEqual([STATION.wheel, STATION.mast])
    expect(stages({ ring: 0.3 })).toEqual([STATION.port, STATION.wheel])
    expect(stages({ ring: 1, stage: STAGE.inward })).toEqual([STATION.city, STATION.port])
  })

  test('a breakaway has no ring of its own, so its years count', () => {
    expect(stages({ native: false, age: 1e6 })).toEqual([STATION.wheel, STATION.mast])
    expect(stages({ native: false, age: 9e8 })).toEqual([STATION.city, STATION.port])
  })

  test('dark in a dark age, broken after the end, larger where the people was great', () => {
    expect(stationsOf(facts({ dark: true })).every((s) => s.state === STATE.dark)).toBe(true)
    expect(stationsOf(facts({ stage: STAGE.ended })).every((s) => s.state === STATE.broken)).toBe(true)
    expect(stages({ stage: STAGE.ended, peak: 1 })[0]).toBe(STATION.wheel)
    expect(stages({ stage: STAGE.ended, peak: 40 })[0]).toBe(STATION.city)
  })
})

/* A home at (W/2, H/2) whose drawn radius goes with the zoom. */
const radiusAt = (zoom: number): number => Math.min(130, 2 + zoom / 200)
const rich = stationsOf(facts({ ring: 0.7, wealth: 1 }))
const towns = Array.from({ length: 30 }, (_, k) => {
  const y = 0.8 * Math.sin(k * 2.4)
  const c = Math.sqrt(1 - y * y)
  return { x: c * Math.cos(k * 1.7), y, z: c * Math.sin(k * 1.7) }
})
const fb = new Framebuffer(W, H)

function home(zoom: number, flow: number, more: Partial<StationHome> = {}): StationHome {
  const at = { x: W / 2, y: H / 2, r: radiusAt(zoom) }
  clearDiscs()
  clearCraftMarks()
  clearStationMarks()
  return { key: 71, seed: 9, civ: 4, family: familyOf(5, 4, 2), stations: rich, at, disc: addDisc(at.x, at.y, at.r), light: 2.5, zoom, clock: flow, time: flow, wall: flow, alpha: 1, ring: 0, joined: (more.ring ?? 0) > 0 ? 1 : 0, ground: { towns, turns: flow / 60, day: 60 }, ...more }
}

const lit = (f: Framebuffer): number => f.emissive.reduce((n, v) => n + (v > 0 ? 1 : 0), 0)
const wipe = (): void => fb.clear(0)

/* Draws a home until all its parts are in, then once more on a clean frame. */
function whole(h: () => StationHome): void {
  for (let k = 0; k < 12; k++) {
    drawStations(fb, h())
  }
  wipe()
  drawStations(fb, h())
}

let key = 1000

describe('how a station is drawn', () => {
  test('its width never falls on the way in, and it is one size across the end of a stage', () => {
    for (const grown of [0, 0.7, 1.5, 2, 3.4, 4.9]) {
      let was = 0
      for (let zoom = 20; zoom <= CLOSEST; zoom *= 1.01) {
        const w = stationPx(grown, zoom, radiusAt(zoom))
        expect(w).toBeGreaterThanOrEqual(was)
        was = w
      }
      expect(was).toBeGreaterThan(9)
    }
    for (const s of [1, 2, 3, 4]) {
      expect(Math.abs(stationPx(s, CLOSEST, 130) - stationPx(s - 1e-6, CLOSEST, 130))).toBeLessThan(0.01)
    }
  })

  test('every plan and stage has a dock for each of its ferries at every width', () => {
    for (let civ = 0; civ < 10; civ++) {
      const family = familyOf(3, civ, 1)
      for (let stage = 0; stage <= STATION.city; stage++) {
        for (const w of [8, 14, STATION_WIDTH[stage]]) {
          const pose: StationPose = { x: 100, y: 100, w, light: 1, night: false, clock: 0 }
          const docks = docksOf({ family, stage, state: STATE.live, seed: 2 }, pose)
          expect(docks.length).toBeGreaterThanOrEqual(FERRIES[stage])
        }
      }
    }
  })

  test('a dark station has no light, and a broken one has lost some of itself', () => {
    for (let civ = 0; civ < 10; civ++) {
      const look = (state: number): StationPaint => ({ family: familyOf(3, civ, 1), stage: STATION.port, state, seed: 4 })
      const pose: StationPose = { x: 200, y: 130, w: 32, light: 1, night: true, clock: 3 }
      const drawn = [STATE.live, STATE.dark, STATE.broken].map((state) => {
        wipe()
        return [drawStation(fb, look(state), pose, clear), lit(fb)]
      })
      expect(drawn[0][1]).toBeGreaterThan(3)
      expect(drawn[1][1]).toBe(0)
      expect(drawn[2][1]).toBe(0)
      expect(drawn[2][0]).toBeLessThan(drawn[1][0])
    }
  })

  test('a station is dark behind its world from the star, and lit before it', () => {
    expect(inShadow({ x: -1.4, y: 0, z: -0.4 }, 0)).toBe(true)
    expect(inShadow({ x: 1.4, y: 0, z: 0 }, 0)).toBe(false)
    expect(inShadow({ x: 0, y: 1.4, z: 0 }, 0)).toBe(false)
  })
})

describe('where stations go', () => {
  const at: Vec = { x: 0, y: 0, z: 0 }

  test('no pixel of a station comes under a name over or under its world, and the name stays near', () => {
    let painted = 0
    for (const ring of [0, 1.32]) {
      for (let civ = 0; civ < 6; civ++) {
        for (const stations of [rich, stationsOf(facts({ stage: STAGE.spacefaring })), stationsOf(facts({ stage: STAGE.ended, peak: 40 }))]) {
          const reach = nameReach(stations, ring, ring > 0 ? 1 : 0).up
          expect(reach).toBeLessThan(1.15)
          for (const zoom of [1200, 2400, 6000, 15000]) {
            /* A name stands TAG_LEAD_PX of the screen off the reach. */
            const free = radiusAt(zoom) * reach + TAG_LEAD_PX / ART_SCALE
            for (let k = 0; k < 24; k++) {
              whole(() => home(zoom, (k * 90) / 24, { seed: civ, family: familyOf(5, civ, 2), stations, ring, ground: null }))
              const first = fb.pixels.findIndex((v) => v !== 0)
              if (first < 0) {
                continue
              }
              let last = fb.pixels.length - 1
              while (fb.pixels[last] === 0) {
                last--
              }
              painted++
              expect(Math.floor(first / W)).toBeGreaterThanOrEqual(Math.floor(H / 2 - free))
              expect(Math.floor(last / W)).toBeLessThanOrEqual(Math.ceil(H / 2 + free))
            }
          }
        }
      }
    }
    /* Of 3,456; a small one is hidden behind its world now and then. */
    expect(painted).toBeGreaterThan(3000)
  })

  test('no name on any side of the world, its own people\'s banner or a planet\'s, is ever over a station', () => {
    const sides = new Set<string>()
    let seen = 0
    for (const joined of [0, 0.1, 0.5, 0.9, 1]) {
      for (const zoom of [1200, 2400, 6000, 15000]) {
        const r = radiusAt(zoom)
        const looks = rich
        const { up, side } = nameReach(looks, 1.32, joined)
        const room = { x: W / 2, y: H / 2, r: r * (1 + (up - 1) * shownOver(r)), side: r * (1 + (side - 1) * shownOver(r)) }
        const world = { x: W / 2, y: H / 2, r }
        for (const blocked of ['', 'right', 'right left', 'right left above', 'above', 'above below']) {
          const walls: Box[] = blocked.split(' ').flatMap((b) => ({ right: [{ x: (W / 2) * ART_SCALE + 30, y: 0, w: 2000, h: 2000 }], left: [{ x: -2000, y: 0, w: 2000 + (W / 2) * ART_SCALE - 30, h: 2000 }], above: [{ x: 0, y: -2000, w: 4000, h: 2000 + (H / 2) * ART_SCALE - r * ART_SCALE }], below: [{ x: 0, y: (H / 2 + r) * ART_SCALE, w: 4000, h: 2000 }] })[b] ?? [])
          const tags = new SystemTags().place({ names: [{ text: 'n', ...world, size: 1 }], discs: [world, room] }, [{ ...world, civ: 1 } as unknown as WorldLabel], () => ({ key: 'c', size: 3 }) as BannerItem, { name: () => ({ w: 60, h: 18 }), banner: () => ({ w: 90, h: 22 }) }, walls, W * ART_SCALE * 2, H * ART_SCALE)
          const boxes: Box[] = [...tags.names.map((n) => ({ x: n.x, y: n.y, w: 60, h: 18 })), ...tags.banners.map((b) => b.box)]
          for (const b of boxes) {
            sides.add(b.x > (W / 2) * ART_SCALE ? 'right' : b.x + b.w < (W / 2) * ART_SCALE ? 'left' : b.y < (H / 2) * ART_SCALE ? 'above' : 'below')
            for (let k = 0; k < 60; k++) {
              for (const time of [0, 31, 62]) {
                const o = { seed: 3 + (k % 5), ring: 1.32, joined, clock: k * 1.5, time }
                for (const [j, look] of looks.entries()) {
                  stationAt(o, j, at)
                  const half = (stationPx(look.grown, zoom, r) / 2) * ART_SCALE
                  const x = (W / 2 + r * at.x) * ART_SCALE
                  const y = (H / 2 + r * at.y) * ART_SCALE
                  expect(x + half < b.x || x - half > b.x + b.w || y + half < b.y || y - half > b.y + b.h).toBe(true)
                  seen++
                }
              }
            }
          }
        }
      }
    }
    expect(seen).toBeGreaterThan(20000)
    expect(sides.size).toBe(4)
  })

  test('a pair is on opposite sides, one of them before the world, also on the way onto a ring', () => {
    for (const joined of [0, 0.3, 0.5, 0.8, 1]) {
      for (let k = 0; k < 40; k++) {
        const o = { seed: 3, ring: 1.32, joined, clock: k * 2.3, time: k * 7.1 }
        const a = { ...stationAt(o, 0, at) }
        const b = stationAt(o, 1, at)
        expect(Math.hypot(a.x + b.x, a.y + b.y, a.z + b.z)).toBeLessThan(1e-9)
      }
    }
  })

  test('on a ring it keeps to the ring and its clock', () => {
    const one = { ...stationAt({ seed: 3, ring: 1.32, joined: 1, clock: 0, time: 20 }, 0, at) }
    expect(Math.hypot(one.x, one.y, one.z)).toBeCloseTo(1.32, 6)
    const other = stationAt({ seed: 8, ring: 1.32, joined: 1, clock: 55, time: 20 }, 0, at)
    expect(Math.hypot(other.x - one.x, other.y - one.y, other.z - one.z)).toBeLessThan(1e-9)
  })
})

describe('a ring begun under a people with stations', () => {
  test('is joined without a jump whatever the two clocks do, and as long as it takes', () => {
    for (const pace of [0, 0.3, 1, 2.6, -0.5]) {
      for (let seed = 0; seed < 6; seed++) {
        for (const share of [0.002, 0.01, 0.015, 0.02, 0.028, Number.NaN]) {
          let was: Vec | null = null
          for (let f = 0; f < 300 * 30; f++) {
            const clock = f / 30
            const joined = joinedAt(Number.isNaN(share) ? clock / 10000 : share)
            const now = { ...stationAt({ seed, ring: 1.32, joined, clock, time: 100 + pace * clock }, 0, { x: 0, y: 0, z: 0 }) }
            if (was !== null) {
              expect(Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z)).toBeLessThan(0.05)
            }
            was = now
          }
        }
      }
    }
  })

  test('brings them down to it without a jump', () => {
    for (let seed = 0; seed < 20; seed++) {
      let was: Vec | null = null
      for (let share = 0; share <= 0.04; share += 0.0002) {
        const now = { ...stationAt({ seed, ring: 1.32, joined: joinedAt(share), clock: 31, time: 77 }, 0, { x: 0, y: 0, z: 0 }) }
        const reach = Math.hypot(now.x, now.y, now.z)
        expect(reach).toBeGreaterThan(1.3)
        expect(reach).toBeLessThan(1.48)
        if (was !== null) {
          expect(Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z)).toBeLessThan(0.065)
        }
        was = now
      }
      const on = stationAt({ seed: 1, ring: 1.32, joined: 1, clock: 31, time: 77 }, 0, { x: 0, y: 0, z: 0 })
      expect(Math.hypot(on.x - (was?.x ?? 9), on.y - (was?.y ?? 9), on.z - (was?.z ?? 9))).toBeLessThan(1e-9)
    }
  })
})

describe('the seat of a people', () => {
  const surface = { cols: 64, rows: 32, seed: 5 } as Surface
  const rig = (locked: boolean, climate: Climate | null = null): GroundRig => ({ slot: { current: surface, climateMap: climate, day: 60, locked } as GroundRig['slot'], globe: { home: null } })

  test('its ferries wait for the globe, and its ground turns as the globe does', () => {
    expect(groundOf(null, false, 1, 30)).toBeNull()
    expect(groundOf({ slot: { current: null } as GroundRig['slot'], globe: { home: null } }, false, 1, 30)).toBeNull()
    expect(groundOf(rig(false), false, 1, 30)).toEqual({ towns: [], turns: 0.5, day: 60 })
    const locked = groundOf(rig(true), false, 1, 30)
    expect(locked?.day).toBe(0)
    expect(locked?.turns).toBe(groundOf(rig(true), false, 1, 90)?.turns ?? Number.NaN)
  })

  test('its towns are where the globe draws them, turned by the hand and by the clock', () => {
    const slot = new PortraitSurface()
    slot.select(samplePlanet('temperate', planetSeed(101, 3)), 'temperate', 101, 3, representativeTempK('temperate'), 0.25, 0, { ...NEUTRAL_LOOK, life: 7, civ: { stage: STAGE.spacefaring, hue: 5, cover: 0.45, mode: 0, ice: false } })
    const { cols, rows, seed } = slot.current as Surface
    const globe = new CloseGlobe()
    const sites = townSitesOf(slot.climateMap ?? undefined, null, cols, rows, seed)?.sites ?? []
    let seen = 0
    for (const [time, turned] of [[0, 0], [17, 0], [17, 2.1], [40, -9.4]]) {
      globe.draw(new Framebuffer(200, 200), 100, 100, 80, slot, { x: 1, y: 0 }, time, { viewLon: turned })
      const ground = groundOf({ slot, globe }, false, 0, time, turned)
      expect(ground?.towns.length).toBe(sites.length)
      for (const [k, site] of sites.entries()) {
        const at = { ...groundAt(ground?.towns[k] as Vec, ground?.turns ?? 0, { x: 0, y: 0, z: 0 }) }
        const drawn = globe.cellOnScreen(site.cell, cols, rows, { x: 0, y: 0, front: false, lit: 0 })
        if (drawn?.front === true && at.z > 0.2) {
          expect(Math.hypot(100 + 80 * at.x - drawn.x, 100 + 80 * at.y - drawn.y)).toBeLessThan(4)
          seen++
        }
      }
    }
    expect(seen).toBeGreaterThan(8)
  })

  test('what was kept for one universe is forgotten in the next', () => {
    whole(() => home(CLOSEST, 5, { key: 4000 }))
    expect(stationMarks().length).toBe(2)
    forgetStations()
    expect(stationMarks().length).toBe(0)
    drawStations(fb, home(CLOSEST, 5, { key: 4000 }))
    expect(stationMarks().length).toBe(0)
  })

  test('a name over the seat stands clear of its ring as the stations join it', () => {
    const seat = (ring: number): StationSeat => ({ civ: 1, hue: 2, slot: 3, ring, settled: false, looks: rich })
    expect(seatReach(seat(0), 1.32)).toEqual(nameReach(rich, 0, 0))
    expect(seatReach(seat(1), 1.32)).toEqual(nameReach(rich, 1.32, 1))
  })
})

interface Seen {
  x: number
  y: number
  len: number
  hidden: boolean
}

const ferries = (): Map<number, Seen> => new Map(flowMarks().map((m) => [m.id, { x: m.x, y: m.y, len: m.len, hidden: m.hidden }]))

describe('the ferries', () => {
  beforeEach(() => {
    key += 7
  })

  test('fly without a jump for ten minutes, out of any town and into any dock', () => {
    for (const ring of [0, 1.32]) {
      let was = new Map<number, Seen>()
      let ups = 0
      for (let f = 0; f < 600 * 30; f++) {
        drawStations(fb, home(CLOSEST, f / 30, { key: key + ring, ring }))
        const now = ferries()
        for (const [id, m] of now) {
          const b = was.get(id)
          if (b !== undefined && m.len > 1 && b.len > 1 && !(m.hidden && b.hidden)) {
            expect(Math.hypot(m.x - b.x, m.y - b.y)).toBeLessThan(4)
            ups++
          }
          expect(Math.abs(m.len - (b?.len ?? m.len))).toBeLessThan(1.5)
        }
        was = now
      }
      expect(ups).toBeGreaterThan(10000)
    }
  })

  const paces: { name: string; day: number; time: (f: number) => number; more: (f: number) => number }[] = [40, 120].flatMap((day) => [
    { name: 'with its clock', day, time: (f: number) => f, more: () => 0 },
    { name: 'on a standing clock', day, time: () => 100, more: () => 0 },
    { name: 'on a standing clock, slowly turned', day, time: () => 100, more: (f: number) => (f / 60) % 1 },
    { name: 'on a clock twice as fast', day, time: (f: number) => 100 + f * 2, more: () => 0 },
  ])
  for (const { name, day, time, more } of paces) {
    test(`come down where they are seen, the ground of a ${day} s day ${name}`, () => {
      key += 7
      let landed = 0
      let unseen = 0
      let was = new Map<number, Seen>()
      for (let f = 0; f < 400 * 30; f++) {
        drawStations(fb, home(CLOSEST, f / 30, { key, time: time(f / 30), ground: { towns, turns: time(f / 30) / day + more(f / 30), day } }))
        const now = ferries()
        for (const [id, b] of was) {
          const m = now.get(id)
          if (m === undefined) {
            continue
          }
          if (b.len > 0 && m.len === 0) {
            landed++
            unseen += b.hidden ? 1 : 0
          }
          if (m.len > 1 && b.len > 1 && !(m.hidden && b.hidden)) {
            expect(Math.hypot(m.x - b.x, m.y - b.y)).toBeLessThan(5)
          }
        }
        was = now
      }
      expect(landed).toBeGreaterThan(25)
      expect(unseen / landed).toBeLessThan(0.06)
    })
  }

  test('swing over to another town in sight when the clock changes on their way, without a jump', () => {
    let fastest = 0
    let time = 0
    let was = new Map<number, Seen>()
    let turned = 0
    let landed = 0
    let unseen = 0
    for (let f = 0; f < 1800 * 30; f++) {
      const at = f / 30
      const rung = Math.floor(at / 47) % 4
      time += [1, 0, 3, 0.2][rung] / 30
      turned += rung === 1 ? 1 / 60 / 30 : 0
      drawStations(fb, home(CLOSEST, at, { key, time, ground: { towns, turns: time / 60 + turned, day: 60 } }))
      const now = ferries()
      for (const [id, m] of now) {
        const b = was.get(id)
        if (b !== undefined && m.len > 1 && b.len > 1 && !(m.hidden && b.hidden)) {
          fastest = Math.max(fastest, Math.hypot(m.x - b.x, m.y - b.y))
        }
        if (b !== undefined && b.len > 0 && m.len === 0) {
          landed++
          unseen += b.hidden ? 1 : 0
        }
      }
      was = now
    }
    expect(fastest).toBeLessThan(9)
    expect(landed).toBeGreaterThan(150)
    expect(unseen / landed).toBeLessThan(0.08)
  })

  test('a ferry at the dock lies on it, its bow a pixel off the light', () => {
    let docked = 0
    whole(() => home(CLOSEST, 0, { key, stations: rich.slice(0, 1) }))
    for (let f = 0; f < 3000; f++) {
      const h = home(CLOSEST, f / 10, { key, stations: rich.slice(0, 1) })
      drawStations(fb, h)
      const [mark] = stationMarks()
      const docks = docksOf({ family: h.family, stage: stageOf(rich[0]), state: STATE.live, seed: h.seed }, { x: mark.x, y: mark.y, w: mark.w, light: h.light, night: false, clock: h.clock })
      for (const m of ferries().values()) {
        const off = docks.map((d) => Math.hypot(m.x - Math.floor(mark.x) - d.x - (d.dx * m.len) / 2, m.y - Math.floor(mark.y) - d.y - (d.dy * m.len) / 2))
        docked += Math.min(...off) < 0.01 ? 1 : 0
      }
    }
    /* A stay is 0.45 of a round of 2.59, and three ferries fly. */
    expect(docked / 9000).toBeGreaterThan(0.12)
    expect(docked / 9000).toBeLessThan(0.23)
  })

  test('a pause stops them and the stations', () => {
    whole(() => home(CLOSEST, 40, { key }))
    const a = [ferries(), structuredClone(stationMarks())]
    drawStations(fb, home(CLOSEST, 40, { key }))
    expect([ferries(), structuredClone(stationMarks())]).toEqual(a)
  })

  test('the same people and world look the same after a reload', () => {
    let clock = 0
    const shot = (k: number): number[] => {
      whole(() => home(CLOSEST, clock, { key: k }))
      return [...fb.pixels]
    }
    for (const at of [3, 12, 40, 411, 90210]) {
      clock = at
      expect(shot(key)).toEqual(shot((key += 7)))
    }
    /* And the same as where a home that was watched all along has come to. */
    const watched = (key += 7)
    for (clock = 0; clock < 300; clock += 0.1) {
      drawStations(fb, home(CLOSEST, clock, { key: watched }))
    }
    expect(shot(watched)).toEqual(shot((key += 7)))
  })

  test('none fly from a dark or broken station', () => {
    for (const f of [{ dark: true }, { stage: STAGE.ended }]) {
      whole(() => home(CLOSEST, 5, { key, stations: stationsOf(facts(f)) }))
      expect(flowMarks().length).toBe(0)
      expect(stationMarks().length).toBe(2)
    }
  })

  test('a home with no towns has one lit pad, and its ferries use it', () => {
    let landed = 0
    for (let f = 0; f < 2000; f++) {
      drawStations(fb, home(CLOSEST, f / 10, { key, ground: { towns: [], turns: f / 600, day: 60 } }))
      landed += [...ferries().values()].filter((m) => m.len > 0.5 && m.len < 4).length
    }
    expect(landed).toBeGreaterThan(0)
    wipe()
    let glows = 0
    for (let k = 0; k < 60; k++) {
      drawStations(fb, home(CLOSEST, 0, { key, stations: stationsOf(facts({ stage: STAGE.spacefaring })), ground: { towns: [], turns: k / 60, day: 60 } }))
      glows = Math.max(glows, lit(fb))
    }
    expect(glows).toBeGreaterThan(4)
  })
})

describe('a zoom from the map to the closest globe', () => {
  test('no station or ferry comes, goes or jumps', () => {
    for (const ring of [0, 1.32]) {
      let was: Map<string, Seen> | null = null
      let followed = 0
      whole(() => home(1200, 30, { key: 5000 + ring, ring }))
      for (let zoom = 200; zoom < CLOSEST; zoom *= 1.01) {
        drawStations(fb, home(zoom, 30, { key: 5000 + ring, ring }))
        const now = new Map<string, Seen>([...ferries()].map(([id, m]) => [`ferry ${id}`, m]))
        for (const m of stationMarks()) {
          now.set(`station ${m.k}`, { x: m.x, y: m.y, len: m.w, hidden: false })
        }
        const pull = radiusAt(zoom) / radiusAt(zoom / 1.01)
        for (const [k, m] of now) {
          const b = was?.get(k)
          expect(b !== undefined || was === null || m.len < 1.2 || m.hidden).toBe(true)
          if (b !== undefined) {
            expect(Math.abs(m.len - b.len)).toBeLessThan(1.5)
            expect(Math.hypot(m.x - W / 2 - (b.x - W / 2) * pull, m.y - H / 2 - (b.y - H / 2) * pull)).toBeLessThan(4)
            followed++
          }
        }
        for (const [k, b] of was ?? []) {
          expect(now.has(k) || b.len < 1.2).toBe(true)
        }
        was = now
      }
      expect(followed).toBeGreaterThan(400)
    }
  })
})
