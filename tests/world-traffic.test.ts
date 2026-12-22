import { describe, expect, test } from 'bun:test'
import { WORLD_CITY_NAMES, WORLD_COUNTRY_NAMES, WORLD_LOG_COLUMNS, WORLD_REGION_COLUMNS, WORLD_WAR_NAMES } from '../src/features/worlds/frame'
import { CloseGlobe } from '../src/render/closeGlobe'
import { Framebuffer } from '../src/render/framebuffer'
import { C } from '../src/render/palette'
import type { PortraitSurface } from '../src/render/surfaceSlot'
import { worldPaintKey, type WorldPaintSource } from '../src/render/worldGlobe'
import { WORLD_MARK } from '../src/render/worldInk'
import { buildWorldMap, type WorldMap, type WorldRoute } from '../src/render/worldMap'
import { rungOffset, WorldTraffic } from '../src/render/worldTraffic'
import { AIR_ERA, MAX_MARKS, TRAFFIC_R } from '../src/render/worldTraffic.constants'
import { NO_TRAFFIC, planWorldTraffic, type TrafficPeople, type TrafficPlan } from '../src/render/worldTrafficPlan'
import type { WorldView } from '../src/render/worldPaint'
import { mainRoads, sizeClass } from '../src/render/worldRoads'
import { STAGE } from '../src/systems/civ/config'
import { advance } from '../src/systems/civ/loop'
import { buildWorld, classById } from '../src/systems/world/classes'
import { ERA, WORLD } from '../src/systems/world/config'
import { createRun } from '../src/systems/world/run'
import { advanceWorld } from '../src/systems/world/tick'
import type { WorldState } from '../src/systems/world/types'
import type { WorldDetail } from '../src/worker/worldTables'

/* Traffic on the watched home world's globe (LB-133 step 4): who gets marks by era and state, none across a war, from a ruin or a starving town or after the end, marks that keep their place on the ladder, a deterministic and pausable motion, a draw that never repaints the cached globe, and its budget on the busiest plan. */

function table<T>(list: readonly T[], names: readonly (keyof T)[]): Float64Array {
  const out = new Float64Array(list.length * names.length)
  list.forEach((item, k) => names.forEach((name, i) => (out[k * names.length + i] = (item[name] as number | undefined) ?? -1)))
  return out
}

function detailOf(w: WorldState): WorldDetail {
  const regions = new Float64Array(WORLD.regions * WORLD_REGION_COLUMNS)
  for (let r = 0; r < WORLD.regions; r++) {
    regions.set([w.owner[r], w.culture[r], w.pop[r] ?? 0, w.devast[r] ?? 0, w.city[r], w.takenAt[r] ?? -1, w.sickAt[r] ?? -1, w.hungerAt[r] ?? -1, w.fedAt[r] ?? -1], r * WORLD_REGION_COLUMNS)
  }
  const log = new Float64Array(w.log.length * WORLD_LOG_COLUMNS)
  w.log.forEach((row, k) => log.set(row.slice(0, WORLD_LOG_COLUMNS), k * WORLD_LOG_COLUMNS))
  return { civ: w.civ, regions, countries: table(w.countries, WORLD_COUNTRY_NAMES), cities: table(w.cities, WORLD_CITY_NAMES), wars: table(w.wars, WORLD_WAR_NAMES), log }
}

const built = buildWorld(classById('temperate'), 1003)

/* One civ of the real model on one temperate world, run to the industrial age with a dozen towns or more. */
function grow(): WorldState {
  const run = createRun(3, built.land, built.kind.under)
  let year = run.found
  for (let guard = 0; guard < 200000; guard++) {
    const s = run.world
    if (s.stage === STAGE.ended || (s.cities.filter((c) => c.diedAt < 0).length >= 12 && s.era >= ERA.industrial)) {
      break
    }
    year += s.stage === STAGE.rising ? 2000 : s.stage <= STAGE.spacefaring ? 10 : 1e7
    advance(run.civ, Math.floor(year))
    advanceWorld(run.world, run.land, Math.min(run.civ.civYear, year + 1), 1e6)
  }
  return run.world
}

const grown = grow()
const detail = detailOf(grown)
const mapAt = (era: number, edit?: (d: WorldDetail) => void): WorldMap => {
  const d: WorldDetail = { ...detail, regions: detail.regions.slice(), cities: detail.cities.slice() }
  edit?.(d)
  return buildWorldMap({ civ: grown.civ, seed: grown.seed, era, stage: grown.stage, regions: d.regions, countries: d.countries, cities: d.cities, wars: d.wars }, built.land)
}
const map = mapAt(grown.era)
const living: TrafficPeople = { ended: false, busy: 1, spacefaring: false, ring: 0, seated: true }
const regionOf = (cell: number): number => built.land.cellRegion[cell]

describe('who gets traffic', () => {
  test('the grown world has towns and routes to carry it', () => {
    expect(map.living).toBeGreaterThanOrEqual(12)
    expect(map.routes.length).toBeGreaterThan(8)
  })

  test('by era: none in the camps, single marks for villages, more in the industrial age, air and orbit only in the space age', () => {
    expect(planWorldTraffic(mapAt(ERA.camps), living).total).toBe(0)
    const villages = planWorldTraffic(mapAt(ERA.villages), living)
    expect(villages.links.length).toBeGreaterThan(0)
    expect(villages.links.every((l) => l.marks === 1)).toBe(true)
    const industry = planWorldTraffic(mapAt(ERA.industrial), living)
    expect(industry.total).toBeGreaterThan(villages.total)
    expect(Math.max(...industry.links.map((l) => l.marks))).toBeLessThanOrEqual(4)
    expect(industry.air.length).toBe(0)
    expect(industry.orbit).toBeNull()
    const space = planWorldTraffic(mapAt(AIR_ERA), { ...living, spacefaring: true })
    expect(space.air.length).toBeGreaterThan(0)
    expect(space.orbit).not.toBeNull()
    expect(planWorldTraffic(mapAt(AIR_ERA), { ...living, spacefaring: true, ring: 0.5 }).orbit?.marks).toBeGreaterThan(space.orbit?.marks ?? 0)
  })

  test('a people that ended, a dark age, or a world that is no longer the seat', () => {
    expect(planWorldTraffic(map, { ...living, ended: true }).total).toBe(0)
    expect(planWorldTraffic(map, { ...living, busy: 0 }).total).toBe(0)
    expect(planWorldTraffic(mapAt(AIR_ERA), { ...living, spacefaring: true, seated: false }).orbit).toBeNull()
    expect(planWorldTraffic(mapAt(ERA.kingdoms), { ...living, busy: 1.5 }).total).toBeGreaterThan(planWorldTraffic(mapAt(ERA.kingdoms), living).total)
  })

  test('none across a border at war, thinner across a closed one', () => {
    const plan = planWorldTraffic(map, living)
    const cross = map.routes.find((r) => map.owner[regionOf(r.a)] !== map.owner[regionOf(r.b)] && plan.links.some((l) => l.a === r.a && l.b === r.b))
    expect(cross).toBeDefined()
    const a = map.owner[regionOf(cross!.a)]
    const b = map.owner[regionOf(cross!.b)]
    const atWar: WorldMap = { ...map, wars: new Set([...map.wars, a * 256 + b, b * 256 + a]) }
    const warred = planWorldTraffic(atWar, living)
    for (const l of warred.links) {
      const x = map.owner[regionOf(l.a)]
      const y = map.owner[regionOf(l.b)]
      expect(x === a && y === b).toBe(false)
      expect(x === b && y === a).toBe(false)
    }
    const crossMarks = (p: TrafficPlan): number => p.links.filter((l) => map.owner[regionOf(l.a)] !== map.owner[regionOf(l.b)]).reduce((n, l) => n + l.marks, 0)
    const open: WorldMap = { ...map, countries: map.countries.map((c) => ({ ...c, open: 1 })) }
    const closed: WorldMap = { ...map, countries: map.countries.map((c) => ({ ...c, open: 0 })) }
    expect(crossMarks(planWorldTraffic(closed, living))).toBeLessThan(crossMarks(planWorldTraffic(open, living)))
  })

  test('a ruined or a starving town sends nothing', () => {
    const plan = planWorldTraffic(map, living)
    const busiest = plan.links[0]
    const region = regionOf(busiest.a)
    const starving: WorldMap = { ...map, starving: map.starving.map((v, r) => (r === region ? 1 : v)) }
    expect(planWorldTraffic(starving, living).links.some((l) => regionOf(l.a) === region || regionOf(l.b) === region)).toBe(false)
    const ruined: WorldMap = { ...map, towns: map.towns.map((t) => (t.region === region ? { ...t, ruin: true, capital: false } : t)) }
    expect(planWorldTraffic(ruined, living).links.some((l) => regionOf(l.a) === region || regionOf(l.b) === region)).toBe(false)
  })

  test('the famine columns of the frame mark a starving region', () => {
    const r = map.towns[0].region
    const hungry = mapAt(grown.era, (d) => {
      d.regions[r * WORLD_REGION_COLUMNS + 7] = 100
      d.regions[r * WORLD_REGION_COLUMNS + 8] = -1
    })
    expect(hungry.starving[r]).toBe(1)
    const fed = mapAt(grown.era, (d) => {
      d.regions[r * WORLD_REGION_COLUMNS + 7] = 100
      d.regions[r * WORLD_REGION_COLUMNS + 8] = 140
    })
    expect(fed.starving[r]).toBe(0)
  })
})

describe('the ladder', () => {
  test('each step keeps the marks of the one below in place, and adds marks between them', () => {
    for (const n of [2, 4, 8]) {
      for (let k = 0; k < n / 2; k++) {
        expect(rungOffset(k, n)).toBe(rungOffset(k, n / 2))
      }
      expect(new Set(Array.from({ length: n }, (_, k) => rungOffset(k, n))).size).toBe(n)
    }
  })
})

const slot = { current: built.surface, climateMap: built.climate, day: 40, locked: false, tilt: 0.3, season: 0, orbitSeasonAt: () => 0 } as unknown as PortraitSurface
const light = { x: -0.8, y: -0.3 }
const R = 80
const SIZE = 200

function drawn(globe: CloseGlobe, source: WorldPaintSource | undefined): Framebuffer {
  const fb = new Framebuffer(SIZE, SIZE)
  fb.clear(C.void)
  globe.draw(fb, SIZE / 2, SIZE / 2, R, slot, light, 5, { clouds: false, world: source })
  return fb
}

function sourceOf(plan: TrafficPlan, flow: { t: number }): { src: WorldPaintSource; traffic: WorldTraffic } {
  const traffic = new WorldTraffic(() => flow.t)
  traffic.plan = plan
  return { src: { map, view: 'cities', flash: false, key: worldPaintKey(map, 'cities', false), traffic }, traffic }
}

const TRAFFIC_INKS = new Set<number>([WORLD_MARK.traffic, WORLD_MARK.trafficSea, WORLD_MARK.trafficNight, WORLD_MARK.trafficAir])
const marksIn = (fb: Framebuffer): number => fb.pixels.reduce((n, p) => n + (TRAFFIC_INKS.has(p) ? 1 : 0), 0)

describe('the marks on the globe', () => {
  const plan = planWorldTraffic(mapAt(AIR_ERA), { ...living, spacefaring: true, ring: 1 })

  test('drawn over the sprite: the cached globe is never repainted for them, and they move with the clock', () => {
    const flow = { t: 0 }
    const { src } = sourceOf(plan, flow)
    const globe = new CloseGlobe()
    globe.settle(slot, R)
    for (let i = 0; i < 40; i++) {
      drawn(globe, src)
    }
    const renders = globe.stats.renders
    const frames: string[] = []
    for (let i = 1; i <= 6; i++) {
      flow.t = i * 0.2
      const fb = drawn(globe, src)
      expect(marksIn(fb)).toBeGreaterThan(0)
      frames.push(fb.pixels.join(','))
    }
    expect(globe.stats.renders).toBe(renders)
    expect(new Set(frames).size).toBe(6)
  })

  test('still while the clock stands, and deterministic from the same clock', () => {
    const flow = { t: 0 }
    const one = sourceOf(plan, flow)
    const two = sourceOf(plan, flow)
    const globe = new CloseGlobe()
    globe.settle(slot, R)
    for (let i = 1; i <= 5; i++) {
      flow.t = i * 0.1
      drawn(globe, one.src)
      drawn(globe, two.src)
    }
    const a = drawn(globe, one.src).pixels.join(',')
    const b = drawn(globe, one.src).pixels.join(',')
    expect(b).toBe(a)
    expect(drawn(globe, two.src).pixels.join(',')).toBe(a)
    expect(one.traffic.angle).toBeCloseTo(0.4 / R, 9)
  })

  test('no traffic: the same bytes as a globe without the layer; none below the radius where routes show', () => {
    const globe = new CloseGlobe()
    globe.settle(slot, R)
    const plain = drawn(globe, { map, view: 'cities', flash: false, key: worldPaintKey(map, 'cities', false) })
    const empty = drawn(globe, sourceOf(NO_TRAFFIC, { t: 1 }).src)
    expect(empty.pixels.join(',')).toBe(plain.pixels.join(','))
    const small = new Framebuffer(SIZE, SIZE)
    small.clear(C.void)
    const flow = { t: 0 }
    const { src, traffic } = sourceOf(plan, flow)
    const tiny = new CloseGlobe()
    tiny.draw(small, SIZE / 2, SIZE / 2, TRAFFIC_R - 2, slot, light, 5, { clouds: false, world: src })
    flow.t = 0.1
    tiny.draw(small, SIZE / 2, SIZE / 2, TRAFFIC_R - 2, slot, light, 5, { clouds: false, world: src })
    expect(traffic.cost.draws).toBe(0)
  })

  test('the main roads join every town the whole web joins, with far fewer links, and hold while a town merely grows', () => {
    const groups = (routes: readonly WorldRoute[]): string => {
      const root = new Map<number, number>()
      const find = (c: number): number => (root.has(c) ? find(root.get(c) as number) : c)
      for (const r of routes) {
        const a = find(r.a)
        const b = find(r.b)
        if (a !== b) {
          root.set(a, b)
        }
      }
      const cells = [...new Set(map.routes.flatMap((r) => [r.a, r.b]))]
      return cells.map((c) => cells.findIndex((d) => find(d) === find(c))).join()
    }
    const roads = mainRoads(map)
    expect(groups(roads)).toBe(groups(map.routes))
    expect(roads.length).toBeLessThan(map.routes.length * 0.75)
    expect(roads.every((r) => map.routes.includes(r))).toBe(true)
    expect(mainRoads(map)).toBe(roads)
    const same = { ...map, towns: map.towns.map((t) => ({ ...t, size: sizeClass(t.size * 1.04) === sizeClass(t.size) ? t.size * 1.04 : t.size })) }
    expect(mainRoads(same)).toEqual([...roads])
  })

  test('the Countries view carries traffic too, no more to a link than its own cap', () => {
    const flow = { t: 0 }
    const { src, traffic } = sourceOf(plan, flow)
    const count = (view: WorldView): number => {
      const globe = new CloseGlobe()
      globe.settle(slot, R)
      drawn(globe, src)
      drawn(globe, { ...src, view, key: worldPaintKey(map, view, false) })
      return traffic.cost.marks
    }
    const cities = count('cities')
    const countries = count('countries')
    expect(countries).toBeGreaterThan(5)
    expect(countries).toBeLessThanOrEqual(cities)
  })

  test('budget: the busiest plan draws well under half a millisecond, capped in marks', () => {
    const busiest: TrafficPlan = { ...plan, links: plan.links.map((l) => ({ ...l, marks: 8 })), total: plan.links.length * 8 + plan.total }
    const flow = { t: 0 }
    const { src, traffic } = sourceOf(busiest, flow)
    const globe = new CloseGlobe()
    globe.settle(slot, 120)
    const fb = new Framebuffer(320, 320)
    for (let i = 0; i < 60; i++) {
      flow.t = i * 0.05
      globe.draw(fb, 160, 160, 120, slot, light, 5, { clouds: false, world: src })
    }
    expect(traffic.cost.marks).toBeLessThanOrEqual(MAX_MARKS * 1.15)
    const per = traffic.cost.ms / traffic.cost.draws
    expect(per).toBeLessThan(0.25)
  })
})
