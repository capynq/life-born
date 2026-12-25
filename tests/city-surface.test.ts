import { describe, expect, test } from 'bun:test'
import { WORLD_CITY_NAMES, WORLD_COUNTRY_NAMES, WORLD_LOG_COLUMNS, WORLD_REGION_COLUMNS, WORLD_WAR_NAMES } from '../src/features/worlds/frame'
import { CityRecords, cityOn } from '../src/app/cityRecord'
import { CityNear } from '../src/app/cityNear'
import { CitySurface, type CityClose } from '../src/app/citySurface'
import { SURFACE_SPAN, TOWN_PICK_ART } from '../src/app/citySurface.constants'
import { cityPose, depthAfter, entersSurface, glideDepth, isSurface, townUnder, turnDrift, type TownSpot } from '../src/app/citySurfaceRules'
import { cityWorldOf, famineRunning, fallYearOf } from '../src/app/cityWorld'
import { levelOf, RULES } from '../src/app/zoomLadder'
import { closerCityOf, siteOf, type WorldLook } from '../src/render/closer/fromWorld'
import { makeClouds } from '../src/render/closer/scene/clouds'
import { townHere } from '../src/render/closer/scene/townHere'
import { CORE_FRAME, frameFor, restScale, TOWN_ROWS } from '../src/render/closer/frame'
import { PATCH_COLS, PATCH_ROWS, VIEW_H, VIEW_W } from '../src/render/closer/types'
import { siteOf as regionCell } from '../src/render/worldSite'
import { buildWorldMap, type WorldMap } from '../src/render/worldMap'
import { STAGE } from '../src/systems/civ/config'
import { advance } from '../src/systems/civ/loop'
import { buildWorld, classById } from '../src/systems/world/classes'
import { LOG, WORLD } from '../src/systems/world/config'
import { createRun } from '../src/systems/world/run'
import { snapshotsOf } from '../src/systems/world/snapshot'
import { advanceWorld } from '../src/systems/world/tick'
import type { WorldState } from '../src/systems/world/types'
import type { WorldDetail } from '../src/worker/worldTables'

/* The surface level (LB-133 step 5): its enter and leave rules, the town under the pointer, the picture's handover to and from the globe, the page's record against the model's own, the draw budget on the game path, and a game with no watched world left as it was. */

function table<T>(list: readonly T[], names: readonly (keyof T)[]): Float64Array {
  const out = new Float64Array(list.length * names.length)
  list.forEach((item, k) => names.forEach((name, i) => (out[k * names.length + i] = (item[name] as number | undefined) ?? -1)))
  return out
}

/* The frame's detail for a model world, column for column as features/worlds/frame.ts ships it. */
function detailOf(w: WorldState): WorldDetail {
  const regions = new Float64Array(WORLD.regions * WORLD_REGION_COLUMNS)
  for (let r = 0; r < WORLD.regions; r++) {
    regions.set([w.owner[r], w.culture[r], w.pop[r] ?? 0, w.devast[r] ?? 0, w.city[r], w.takenAt[r] ?? -1, w.sickAt[r] ?? -1, w.hungerAt[r] ?? -1], r * WORLD_REGION_COLUMNS)
  }
  const log = new Float64Array(w.log.length * WORLD_LOG_COLUMNS)
  w.log.forEach((row, k) => log.set(row.slice(0, WORLD_LOG_COLUMNS), k * WORLD_LOG_COLUMNS))
  return { civ: w.civ, regions, countries: table(w.countries, WORLD_COUNTRY_NAMES), cities: table(w.cities, WORLD_CITY_NAMES), wars: table(w.wars, WORLD_WAR_NAMES), log }
}

interface Grown {
  world: WorldState
  look: WorldLook
}

/* One civ of the real model on one temperate world, run until it has towns of several eras and some ruins. */
function grow(): Grown {
  const built = buildWorld(classById('temperate'), 1003)
  const run = createRun(3, built.land, built.kind.under)
  const look: WorldLook = { surface: built.surface, climate: built.climate, input: built.input, land: built.land, massEarth: built.planet.massEarth }
  let year = run.found
  for (let guard = 0; guard < 200000; guard++) {
    const s = run.world
    if (s.stage === STAGE.ended || (s.cities.filter((c) => c.diedAt < 0).length >= 12 && s.cities.some((c) => c.diedAt >= 0) && s.era >= 4)) {
      break
    }
    year += s.stage === STAGE.rising ? 2000 : s.stage <= STAGE.spacefaring ? 10 : 1e7
    advance(run.civ, Math.floor(year))
    advanceWorld(run.world, run.land, Math.min(run.civ.civYear, year + 1), 1e6)
  }
  return { world: run.world, look }
}

const grown = grow()
const detail = detailOf(grown.world)
const map: WorldMap = buildWorldMap({ civ: grown.world.civ, seed: grown.world.seed, era: grown.world.era, stage: grown.world.stage, regions: detail.regions, countries: detail.countries, cities: detail.cities, wars: detail.wars }, grown.look.land)

describe('the surface level rules', () => {
  test('the wheel goes on into a town only at the globe’s closest stop, wheeling in, over a town', () => {
    expect(entersSurface(1.2, 100, 100, 5)).toBe(true)
    expect(entersSurface(1.2, 98, 100, 5)).toBe(true)
    expect(entersSurface(1.2, 90, 100, 5)).toBe(false)
    expect(entersSurface(0.8, 100, 100, 5)).toBe(false)
    expect(entersSurface(1.2, 100, 100, null)).toBe(false)
  })

  test('the depth runs on the zoom’s log scale: SURFACE_SPAN of wheel from the globe to the city, and back', () => {
    let d = 0
    for (let k = 0; k < 10; k++) {
      d = depthAfter(d, Math.pow(SURFACE_SPAN, 0.1))
    }
    expect(d).toBeCloseTo(1, 9)
    expect(depthAfter(1, 2)).toBe(1)
    for (let k = 0; k < 10; k++) {
      d = depthAfter(d, Math.pow(SURFACE_SPAN, -0.1))
    }
    expect(d).toBeCloseTo(0, 9)
    expect(glideDepth(0, 1, 100, 400)).toBeCloseTo(0.25, 12)
    expect(glideDepth(0.9, 1, 400, 400)).toBe(1)
    expect(glideDepth(0.1, 0, 400, 400)).toBe(0)
  })

  test('the ladder reads the surface from half the depth on, and the old levels below it', () => {
    expect(isSurface(0.49)).toBe(false)
    expect(isSurface(0.5)).toBe(true)
    expect(levelOf({ far: 0, system: 1, surface: 0.6 }, 5000)).toBe('surface')
    expect(levelOf({ far: 0, system: 1, surface: 0.2 }, 5000)).toBe('globe')
    expect(levelOf({ far: 0, system: 1 }, 5000)).toBe('globe')
    expect(RULES.civLabels.shown({ far: 0, system: 1, surface: 0.6 })).toBe(false)
    expect(RULES.civLabels.shown({ far: 0, system: 1, surface: 0.2 })).toBe(true)
    expect(RULES.civLabels.shown({ far: 1, system: 0 })).toBe(true)
  })

  test('the town under the pointer is the nearest on the near side within reach, a town before a ruin', () => {
    const spots: TownSpot[] = [
      { region: 1, x: 100, y: 100, front: true, ruin: false },
      { region: 2, x: 103, y: 100, front: true, ruin: false },
      { region: 3, x: 101, y: 100, front: false, ruin: false },
      { region: 4, x: 102, y: 100, front: true, ruin: true },
      { region: 5, x: 102, y: 100, front: true, ruin: false },
    ]
    expect(townUnder(spots, 100.2, 100)?.region).toBe(1)
    expect(townUnder(spots, 102, 100)?.region).toBe(5)
    expect(townUnder(spots, 100 + TOWN_PICK_ART + 3.5, 100)).toBeNull()
    expect(townUnder(spots.filter((s) => s.region === 3), 101, 100)).toBeNull()
  })

  test('the handover: at depth 0 the centre of town sits on the town’s mark, at depth 1 the picture lies on whole device pixels', () => {
    const view = { w: 1290, h: 806, dpr: 2 }
    const anchor = { x: 411, y: 233 }
    for (const [cx, cy] of [[195, 102], [158, 82], [244, 128]]) {
      const placed = frameFor(view, cx, cy)
      const { frame } = placed
      const at = (depth: number): ReturnType<typeof cityPose> => cityPose(depth, anchor, placed, 3, cx, cy)
      const p0 = at(0)
      expect(p0.left + (frame.ox + cx) * p0.scale).toBeCloseTo(anchor.x, 9)
      expect(p0.top + (frame.oy + cy) * p0.scale).toBeCloseTo(anchor.y, 9)
      expect(p0.image).toBe(0)
      expect(VIEW_W * p0.scale).toBeCloseTo(6 * 3, 9)
      const p = at(0.05)
      expect(Math.hypot(p.left + (frame.ox + cx) * p.scale - anchor.x, p.top + (frame.oy + cy) * p.scale - anchor.y)).toBeLessThan(5)
      const p1 = at(1)
      expect([p1.scale, p1.left, p1.top]).toEqual([placed.scale, placed.left, placed.top])
      expect((p1.scale * view.dpr) % 1).toBe(0)
      expect(Math.abs((p1.left * view.dpr) % 1)).toBe(0)
      expect(Math.abs((p1.top * view.dpr) % 1)).toBe(0)
      const near = at(1 - 1e-7)
      expect(near.left).toBeCloseTo(p1.left, 2)
      expect(near.top).toBeCloseTo(p1.top, 2)
    }
    expect(restScale({ w: 1280, h: 800, dpr: 1 })).toBe(3)
    expect(restScale({ w: 1440, h: 900, dpr: 1.5 })).toBe(5 / 1.5)
  })

  test('at rest the core is whole on screen or, in a low window, cut to no less than a town fills, the picture reaches every edge with under one city pixel over it, and the town is centred when there is room', () => {
    const exact = frameFor({ w: 1248, h: 768, dpr: 1 }, 158, 82)
    expect(exact).toEqual({ frame: CORE_FRAME, scale: 3, left: 0, top: 0 })
    for (const [w, h, dpr] of [[1280, 800, 1], [1440, 900, 1], [1440, 900, 2], [1920, 969, 1], [1536, 730, 1.25], [1366, 650, 1], [1290, 700, 1], [3440, 1300, 1], [2560, 1080, 1.5], [1000, 1300, 1]]) {
      for (const [cx, cy] of [[208, 128], [146, 80], [325, 192]]) {
        const view = { w, h, dpr }
        const { frame, scale, left, top } = frameFor(view, cx, cy)
        const eps = 1 / dpr + 1e-9
        for (const [size, before, start, side, core, centre] of [[frame.w, frame.ox, left, w, VIEW_W, cx], [frame.h, frame.oy, top, h, VIEW_H, cy]]) {
          expect(start).toBeLessThanOrEqual(0)
          expect(start + size * scale).toBeGreaterThanOrEqual(side - 1e-9)
          if (core * scale > side) {
            expect(side / scale).toBeGreaterThanOrEqual(TOWN_ROWS)
            expect(before).toBe(0)
            expect(size - core).toBeLessThanOrEqual(1)
            continue
          }
          expect(start).toBeGreaterThan(-scale)
          expect(start + size * scale).toBeLessThan(side + scale + eps)
          const first = start + before * scale
          expect(first).toBeGreaterThanOrEqual(-1e-9)
          expect(first + core * scale).toBeLessThanOrEqual(side + 1e-9)
          const middle = first + centre * scale
          const room = Math.min(centre, core - centre) * scale + (side - core * scale) >= side / 2
          if (room) {
            expect(Math.abs(middle - side / 2)).toBeLessThanOrEqual(eps)
          } else {
            expect(Math.min(first, side - first - core * scale)).toBeLessThanOrEqual(eps)
          }
        }
      }
    }
  })

  test('past the whole city one notch goes near the streets under the pointer, rests on whole device pixels over the whole view, and one notch out comes back', () => {
    for (const view of [{ w: 1440, h: 900, dpr: 1 }, { w: 1366, h: 650, dpr: 1.5 }, { w: 1920, h: 969, dpr: 2 }]) {
      const placed = frameFor(view, 200, 120)
      const near = new CityNear()
      const pose = (depth = 1): ReturnType<typeof cityPose> => {
        const p = cityPose(depth, { x: 400, y: 200 }, placed, 3, 200, 120)
        near.apply(p, view)
        return p
      }
      const whole = pose()
      expect(near.wheel(333, 111, 1.2, false)).toBe(false)
      expect(near.wheel(333, 111, 1 / 1.2, true)).toBe(false)
      expect(near.wheel(333, 111, 1.2, true)).toBe(true)
      expect(near.wheel(333, 111, 1, true)).toBe(true)
      near.step(200)
      expect(near.wheel(900, 500, 1.2, true)).toBe(true)
      near.step(1000)
      const p = pose()
      expect(p.scale).toBe(whole.scale * 2)
      expect((333 - p.left) / p.scale).toBeCloseTo((333 - whole.left) / whole.scale, 0)
      expect(Math.abs((p.left * view.dpr) % 1)).toBeLessThan(1e-9)
      expect(Math.abs((p.top * view.dpr) % 1)).toBeLessThan(1e-9)
      expect(Math.max(p.left, p.top)).toBeLessThanOrEqual(0)
      expect(p.left + placed.frame.w * p.scale).toBeGreaterThanOrEqual(view.w - 1)
      expect(p.top + placed.frame.h * p.scale).toBeGreaterThanOrEqual(view.h - 1)
      expect(near.wheel(10, 10, 1 / 1.2, true)).toBe(true)
      near.step(1000)
      expect(near.near).toBe(0)
      expect(pose()).toEqual(whole)
      expect(near.wheel(10, 10, 1 / 1.2, true)).toBe(false)
    }
  })

  test('the held turn undoes the globe’s drift the short way round', () => {
    expect(turnDrift(0.3, 0.25)).toBeCloseTo(0.05, 12)
    expect(turnDrift(0.02, 0.98)).toBeCloseTo(0.04, 12)
    expect(turnDrift(0.98, 0.02)).toBeCloseTo(-0.04, 12)
  })
})

const LIGHT = { side: 2.7, up: 0.3, tint: [1, 1, 1] as const, season: 1, turns: 0, rock: null, ink: {} }

describe('the city from the page’s tables', () => {
  test('the model ran to towns and ruins', () => {
    expect(map.towns.filter((t) => !t.ruin).length).toBeGreaterThanOrEqual(5)
    expect(grown.world.cities.length).toBeGreaterThan(0)
  })

  test('every town’s record from the frame’s detail equals the record the model itself gives', () => {
    const page = cityWorldOf({ map, detail, snaps: snapshotsOf(grown.world) })
    const famine = famineRunning(detail.log)
    let compared = 0
    for (const t of map.towns) {
      const city = cityOn(page, t.region)
      const own = cityOn(grown.world, t.region)
      expect(city?.id).toBe(own?.id)
      if (city === undefined || own === undefined) {
        continue
      }
      const a = closerCityOf(grown.look, page, city, grown.world.year)
      const b = closerCityOf(grown.look, grown.world, own, grown.world.year)
      if (!famine) {
        expect(a).toEqual(b)
      } else {
        expect({ ...a, blight: 0 }).toEqual({ ...b, blight: 0 })
      }
      compared++
    }
    expect(compared).toBeGreaterThan(4)
  })

  test('the land round a town flows as the world’s own rivers do, and the row repeated past a pole has none', () => {
    const { climate, input, land } = grown.look
    let past = 0
    let flows = 0
    for (let region = 0; region < WORLD.regions; region++) {
      const site = siteOf(grown.look, region)
      const centre = regionCell(land, region)
      if (centre < 0) {
        continue
      }
      const cellOf = (p: number): number => {
        const row = Math.floor(centre / input.cols) + Math.floor(p / PATCH_COLS) - (PATCH_ROWS >> 1)
        const col = (centre + (p % PATCH_COLS) - (PATCH_COLS >> 1) + input.cols - (centre - (centre % input.cols))) % input.cols
        return row < 0 || row >= input.rows ? -1 : row * input.cols + col
      }
      for (let p = 0; p < site.river.length; p++) {
        const cell = cellOf(p)
        if (cell < 0) {
          past++
          expect([site.river[p], site.down[p]]).toEqual([0, -1])
        } else if (site.down[p] >= 0) {
          flows++
          expect(cellOf(site.down[p])).toBe(climate.downstream[cell])
        }
      }
    }
    expect(past).toBeGreaterThan(0)
    expect(flows).toBeGreaterThan(0)
  })

  test('the famine and the Fall are read from the log only where it is exact', () => {
    const log = (rows: number[][]): Float64Array => Float64Array.from(rows.flat())
    expect(famineRunning(log([]))).toBe(false)
    expect(famineRunning(log([[10, LOG.famine, -1, -1, 3]]))).toBe(true)
    expect(famineRunning(log([[10, LOG.famine, -1, -1, 3], [20, LOG.famineEnded, 2, -1, 3]]))).toBe(false)
    expect(fallYearOf(log([[10, LOG.fall, 2, 1, -1], [30, LOG.founded, 0, 0, 0]]))).toBe(10)
    expect(fallYearOf(log([[30, LOG.founded, 0, 0, 0]]))).toBe(-1)
  })

  test('the game path (record and paint) stays inside the Closer budget', () => {
    const records = new CityRecords()
    const out = new Uint32Array(VIEW_W * VIEW_H)
    const clouds = makeClouds()
    const lines: string[] = []
    const medians: number[] = []
    for (const t of map.towns.slice(0, 6)) {
      const r0 = performance.now()
      const now = records.read(map, detail, 1, null, grown.look, t.region, grown.world.year, performance.now())
      const recordMs = performance.now() - r0
      if (now === null) {
        continue
      }
      const scene = townHere(now.record)
      for (let i = 0; i < 10; i++) {
        scene.follow(now.record, null, CORE_FRAME, LIGHT, i)
        scene.paint(i * 0.1, 0.3, clouds, 0.5, out)
      }
      const times: number[] = []
      for (let i = 0; i < 40; i++) {
        const a = performance.now()
        records.read(map, detail, 1, null, grown.look, t.region, grown.world.year, 0)
        scene.follow(now.record, null, CORE_FRAME, LIGHT, 20)
        scene.paint(1 + i * 0.05, 0.3, clouds, (i % 5) / 4, out)
        scene.live(0.05, 1 + i * 0.05, now.record, LIGHT, null, false, out)
        times.push(performance.now() - a)
      }
      times.sort((x, y) => x - y)
      medians.push(times[20])
      lines.push(`${now.name} era ${now.record.eraNow} size ${now.record.size.toFixed(2)}: median ${times[20].toFixed(3)} p90 ${times[36].toFixed(3)} record ${recordMs.toFixed(2)}`)
    }
    console.log(lines.join('\n'))
    expect(medians.length).toBeGreaterThan(0)
    expect(Math.max(...medians)).toBeLessThan(2)
  })
})

describe('the surface level in the close-up', () => {
  const spot = map.towns.find((t) => !t.ruin)
  const site = spot === undefined ? -1 : spot.cell

  function harness(watched: boolean, zoom = 100) {
    const turns: number[] = []
    let shownTurns = 0.25
    const globe = {
      cellOnScreen: (cell: number, _c: number, _r: number, out: { x: number; y: number; front: boolean; lit: number }) => {
        out.x = cell === site ? 200 : 20
        out.y = cell === site ? 150 : 20
        out.front = true
        out.lit = 0.8
        return out
      },
      get shownTurns() {
        return shownTurns
      },
    }
    const close: CityClose = {
      subject: () => ({ starId: 7, planetIndex: 2, moonIndex: null }),
      inLock: () => true,
      get shown() {
        return { starId: 7, planetIndex: 2, moonIndex: -1, actors: [{ planetIndex: 2, moonIndex: null, rig: { globe, slot: { day: 100, locked: false, tilt: 0.3, orbitSeasonAt: (t: number) => t / 1000, climateMap: null } } }] } as never
      },
      holdTurn: (rad: number) => turns.push(rad),
    }
    let mounted = 0
    const surface = new CitySurface({
      seed: 3,
      camera: { zoom, maxZoom: 100 },
      views: {
        mapOf: () => (watched ? map : null),
        detailOf: () => (watched ? detail : null),
        snapshotsOf: () => null,
        lookBack: () => undefined,
        watch: { rowOf: () => null, detailStamp: 1 },
        currentView: 'cities',
      } as never,
      placeOf: (_s, slot) => ({ sysId: 11, slot }),
      running: () => true,
      mount: () => {
        mounted++
        throw new Error('no DOM in a test')
      },
      viewport: () => ({ w: 1280, h: 800, dpr: 1 }),
    })
    surface.bind(close)
    return { surface, turns, mounted: () => mounted, drift: (d: number) => (shownTurns += d) }
  }

  test('no watched world: the wheel, a click and Esc fall through, and nothing is made', () => {
    const h = harness(false)
    h.surface.draw(0)
    h.surface.warm()
    expect(h.surface.wheel(200, 150, 1.2)).toBe(false)
    expect(h.surface.click(200, 150)).toBe(false)
    expect(h.surface.leave()).toBe(false)
    expect(h.surface.depth).toBe(0)
    expect(h.mounted()).toBe(0)
    expect(h.surface.card()).toBeNull()
    expect(h.surface.crumb()).toBeNull()
  })

  test('the wheel past the globe goes into the town under the pointer and out again to the globe', () => {
    const h = harness(true)
    h.surface.draw(0)
    expect(h.surface.wheel(20 + 30, 20, 1.2)).toBe(false)
    expect(h.surface.wheel(201, 150, 0.8)).toBe(false)
    expect(h.surface.wheel(201, 150, 1.2)).toBe(true)
    expect(h.surface.active).toBe(true)
    expect(h.surface.readout().region).toBe(spot?.region ?? -2)
    for (let k = 0; k < 30; k++) {
      h.surface.wheel(0, 0, 1.2)
    }
    expect(h.surface.depth).toBe(1)
    for (let k = 0; k < 60 && h.surface.active; k++) {
      h.surface.wheel(0, 0, 1 / 1.2)
    }
    expect(h.surface.active).toBe(false)
    expect(h.surface.depth).toBe(0)
    expect(h.surface.wheel(0, 0, 1 / 1.2)).toBe(false)
  })

  test('short of the globe’s closest stop the wheel stays the globe’s', () => {
    const h = harness(true, 60)
    h.surface.draw(0)
    expect(h.surface.wheel(201, 150, 1.2)).toBe(false)
  })

  test('a click on a town glides in, Esc glides back out, and the globe’s turn is held while inside', () => {
    const h = harness(true)
    h.surface.draw(0)
    expect(h.surface.click(200, 150)).toBe(true)
    h.surface.draw(16)
    h.drift(0.01)
    h.surface.draw(32)
    expect(h.turns.length).toBe(1)
    expect(h.turns[0]).toBeCloseTo(-0.01 * Math.PI * 2, 12)
    expect(h.surface.click(10, 10)).toBe(true)
    expect(h.surface.leave()).toBe(true)
    for (let t = 48; t < 3000 && h.surface.active; t += 16) {
      h.surface.draw(t)
    }
    expect(h.surface.active).toBe(false)
    expect(h.surface.leave()).toBe(false)
  })
})
