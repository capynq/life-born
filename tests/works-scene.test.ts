import { beforeEach, describe, expect, test } from 'bun:test'
import type { CivInfo } from '../src/app/civBook'
import { CivLayer, type CivSceneInput } from '../src/app/civLayer'
import type { GuardScene } from '../src/app/guardScene'
import type { WorldRow } from '../src/app/worldWatch'
import { ART_SCALE } from '../src/config'
import { Camera, systemViewAlpha } from '../src/render/camera'
import { moonPrep } from '../src/render/closeSceneDraw'
import type { CloseInput } from '../src/render/closeTypes'
import { allTripMarks, clearCraftMarks, flowMarks, legMarks } from '../src/render/craftMarks'
import { Framebuffer } from '../src/render/framebuffer'
import { EASE_S } from '../src/render/guard/guard.constants'
import type { GuardShip, GuardSite } from '../src/render/guard/guardRule'
import { miningMarks } from '../src/render/mining/drawMining'
import { scoopSites } from '../src/render/mining/miningRule'
import { depotTurn, heightAt, placeAt } from '../src/render/mining/scoopWay'
import { planetAnchorInto } from '../src/render/planetGeometry'
import { SceneRenderer } from '../src/render/scene'
import type { SystemRoster } from '../src/render/sceneState'
import { collectSystems } from '../src/render/sceneSystems'
import { drawSystemTraffic } from '../src/render/sceneTraffic'
import { clearWorks, forgetWorks, worksDiscs } from '../src/render/sceneWorks'
import { sightMarks } from '../src/render/sights/drawSight'
import { SIGHT } from '../src/render/sights/sights.constants'
import { stationMarks } from '../src/render/stations/drawStations'
import type { StationSeat } from '../src/render/stations/stationHomes'
import { stationsOf, type StationLook } from '../src/render/stations/stationRule'
import { STATE } from '../src/render/stations/stations.constants'
import { emptyScene, type CivScene } from '../src/render/territoryScene'
import { clearHandover } from '../src/render/trafficHandover'
import type { CraftLeg, SystemCraft, TripCraft } from '../src/render/trafficTypes'
import { yardDiscs, yardMarks } from '../src/render/yards/drawYard'
import type { YardSite } from '../src/render/yards/yardRule'
import { LAUNCH_IN_S } from '../src/render/yards/yards.constants'
import { Kind } from '../src/sim/bodies'
import { systemOfStar } from '../src/systems'
import { STAGE } from '../src/systems/civ/config'
import { TRIP_CARGO, TRIP_KIND, TRIP_OUTCOME, TRIP_PLACE } from '../src/systems/civ/trips.constants'
import type { FrameData } from '../src/worker/protocol'

/* Miners, bases, warships and wrecks (LB-143) from the page's tables to the system view. */

const W = 427
const H = 267
const SEED = 5
const YEAR = 1e10
const look: StationLook = { grown: 4.9, state: STATE.live, ferries: 1 }

function stageOf() {
  for (let id = 7001; ; id++) {
    const spec = systemOfStar(SEED, id)
    const home = spec.planets.find((p) => p.composition === 'rocky' && p.moons.length > 0)
    if (home !== undefined && spec.belts.length > 0 && scoopSites(look, home.index, spec.planets).length > 0) {
      return { id, spec, home, giant: scoopSites(look, home.index, spec.planets)[0].planet }
    }
  }
}

const { id, spec, home, giant } = stageOf()
const { roster } = new SceneRenderer(W, H, SEED) as unknown as { roster: SystemRoster }
const view = { count: 1, kind: new Uint8Array([Kind.Star]), x: new Float64Array([0]), y: new Float64Array([0]), radius: new Float64Array([0.4]), mass: new Float64Array([12]), id: new Float64Array([id]), flags: new Uint8Array([0]), sysId: new Float64Array([id]) }
const seat: StationSeat = { civ: 4, hue: 2, slot: home.index, ring: 1, settled: false, looks: [look] }
const ship = (k: number, foe: boolean): GuardShip => ({ civ: 4, hue: 2, side: foe ? 1 : 0, foe, k, came: -Infinity, left: Infinity })
const war: GuardSite = { slot: home.index, ships: [ship(0, false), ship(1, false), ship(0, true)], wrecks: [{ civ: 4, hue: 2, side: 0, foe: false, most: 4, year: YEAR - 10, came: -Infinity }] }

function draw(put: Partial<CivScene>, zoom: number, slot: number): { fb: Framebuffer; n: number } {
  const camera = new Camera()
  camera.setView(W, H)
  camera.zoom = zoom
  const at = { x: 0, y: 0 }
  planetAnchorInto(at, 0, 0, zoom, spec.planets.find((p) => p.index === slot)!, 3)
  camera.x = at.x / zoom
  camera.y = at.y / zoom
  collectSystems(roster, view, camera, systemViewAlpha(zoom * ART_SCALE), () => spec, SEED, {} as never)
  const fb = new Framebuffer(W, H)
  fb.clear(0)
  const civ = Object.assign(emptyScene(), { craftAlpha: 1, worldYear: YEAR, stationClock: 5 }, put)
  const n = drawSystemTraffic(fb, { epoch: 'cosmos', time: 100, realTime: 3, systemTime: 3, showDarkMatter: false, civ }, { roster, camera, view, seed: SEED, alpha: 1 })
  return { fb, n }
}

beforeEach(() => {
  clearCraftMarks()
  clearWorks()
  forgetWorks()
})

describe('in the system view', () => {
  test('nothing for a system without a people or a war', () => {
    expect(draw({}, 4000, home.index).n).toBe(0)
    expect(worksDiscs()).toHaveLength(0)
  })

  test('a people\'s giant has a scoop, and names keep clear of it', () => {
    const { n } = draw({ stations: new Map([[id, [seat]]]) }, 4000, giant.index)
    expect(n).toBeGreaterThan(0)
    expect(miningMarks().length).toBeGreaterThan(0)
    expect(worksDiscs().some((d) => Math.hypot(d.x - W / 2, d.y - H / 2) < d.r)).toBe(true)
  })

  test('its miners go by their own clock, not by that of the stations', () => {
    const stations = new Map([[id, [seat]]])
    const at = (put: Partial<CivScene>): string => (draw({ stations, ...put }, 4000, giant.index), JSON.stringify(miningMarks()))
    const first = at({ mineClock: 0, stationClock: 5 })
    expect(at({ mineClock: 0, stationClock: 777 })).toBe(first)
    expect(at({ mineClock: 40, stationClock: 5 })).not.toBe(first)
  })

  test('ships and wrecks of a war are drawn with no station there, and names keep clear of them', () => {
    const guards = new Map([[id, [war]]])
    const { n } = draw({ guards }, 9000, home.index)
    expect(n).toBeGreaterThan(0)
    expect(worksDiscs().length).toBeGreaterThan(0)
    const fewer = draw({ guards: new Map([[id, [{ ...war, wrecks: [] }]]]) }, 9000, home.index)
    expect(fewer.n).toBeGreaterThan(0)
    expect(fewer.n).toBeLessThan(n)
    expect(draw({ guards: new Map([[id + 1, [war]]]) }, 9000, home.index).n).toBe(0)
  })

  test('the room of the last draw is let go', () => {
    draw({ guards: new Map([[id, [war]]]) }, 9000, home.index)
    clearWorks()
    expect(worksDiscs()).toHaveLength(0)
  })
})

describe('a yard', () => {
  const HERE = { came: -Infinity, left: Infinity }
  const flying: SystemCraft = { sysId: id, civ: -1, hue: 2, seat: -1, hops: 0, busy: 0, habitats: 0, ring: 0, builders: 2, builderCiv: 4, builderHue: 2, builderSeat: home.index, swarm: 0.4 }
  const yard = { slot: home.index, civ: 4, hue: 2, swarm: HERE, big: null }
  const yards = new Map([[id, [yard]]])
  const put = (flow: number): Partial<CivScene> => ({ yards, craft: new Map([[id, flying]]), craftPace: 0.25, swarmSpin: flow })

  test('stands over the world its builders leave, with a hull in it, and names keep clear of it', () => {
    draw(put(1000), 27000, home.index)
    expect(yardMarks().some((m) => m.kind === 'yard')).toBe(true)
    expect(worksDiscs().length).toBeGreaterThan(0)
    draw({ yards: new Map() }, 27000, home.index)
    expect(yardMarks()).toHaveLength(0)
  })

  test('the hull that is done is the ship that leaves: at the same place, of the same length, without a step', () => {
    let before: { x: number; y: number; len: number }[] = []
    let left = 0
    let fromFlow = new Set<string>()
    for (let f = 0; f < 3600; f++) {
      draw(put(2000 + f / 30), 27000, home.index)
      const flow = flowMarks()
      const key = (m: { lane: number; id: number }): string => `${m.lane}:${m.id}`
      const near = flow.filter((m) => Math.hypot(m.x - yardMarks()[0].x, m.y - yardMarks()[0].y) < 60)
      for (const m of near.filter((q) => f > 0 && q.len > 6 && !fromFlow.has(key(q)))) {
        left++
        const hull = [...before].sort((a, b) => Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y))[0]
        expect(Math.hypot(hull.x - m.x, hull.y - m.y)).toBeLessThan(1.5)
        expect(Math.abs(hull.len - m.len)).toBeLessThan(0.6)
      }
      fromFlow = new Set(near.map(key))
      before = yardMarks().filter((m) => m.kind === 'hull').map(({ x, y, len }) => ({ x, y, len }))
    }
    expect(left).toBeGreaterThan(3)
  })

  test('with all a rich home can have about it at the closest zoom, about twenty things are in view', () => {
    const looks = stationsOf({ stage: STAGE.starfaring, years: 1e9, age: 1e9, wealth: 1, ring: 1, native: true, ice: false, dark: false, peak: 40, leapt: true })
    const rich = { ...flying, civ: 4, seat: home.index, hops: 2, busy: 2, habitats: 12, ring: 1, builders: 4 }
    const fleet = { kind: SIGHT.fleet, slot: home.index, civ: 4, hue: 2, odd: null, ships: 5, came: -Infinity, left: Infinity }
    /* The ferries need the towns of a globe, which is not here: all of them are counted as if in view. */
    const ferries = looks.reduce((n, l) => n + l.ferries, 0)
    let sum = 0
    const inView = (m: { x: number; y: number }): boolean => m.x > 0 && m.y > 0 && m.x < W && m.y < H
    for (let k = 0; k < 200; k++) {
      draw({ ...put(1000 + k * 0.9), craft: new Map([[id, rich]]), stationClock: 5 + k * 11, mineClock: 5 + k * 11, stations: new Map([[id, [{ ...seat, looks }]]]), sights: new Map([[id, fleet]]) }, 27000, home.index)
      const flow = flowMarks().filter((m) => !m.hidden && m.len > 1)
      sum += ferries + [...flow, ...stationMarks(), ...miningMarks(), ...sightMarks(), ...yardMarks().filter((m) => m.kind === 'tug')].filter(inView).length
    }
    const mean = sum / 200
    console.log(`everything in view at the closest zoom: mean ${mean.toFixed(1)}`)
    expect(mean).toBeGreaterThan(15)
    expect(mean).toBeLessThan(22)
  })

  test('never two over one world: builders without a seat and a colony ship that left from the same one share it', () => {
    const craft = new Map([[id, { ...flying, builderSeat: -1 }]])
    const count = (slot: number, civ: number, first: boolean): number => {
      const swarm = { ...yard, slot: -1 }
      const big = { slot, civ, hue: 2, swarm: null, big: HERE }
      draw({ ...put(1000), craft, yards: new Map([[id, first ? [swarm, big] : [big, swarm]]]) }, 27000, home.index)
      return yardMarks().filter((m) => m.kind === 'yard').length
    }
    for (const [civ, first] of [[4, true], [4, false], [9, true], [9, false]] as const) {
      const counts = spec.planets.map((p) => count(p.index, civ, first))
      expect(counts.filter((n) => n === 1)).toHaveLength(1)
      expect(counts.filter((n) => n === 2)).toHaveLength(spec.planets.length - 1)
    }
  })

  test('at a slow clock its hulls are the real builders that leave next, each from its own slip', () => {
    const trip = (n: number, depart: number): TripCraft => ({ id: n, civ: 4, kind: TRIP_KIND.builder, fromSlot: home.index, fromMoon: -1, toSlot: TRIP_PLACE.shell, toSub: -1, depart, arrive: depart + 2, cargo: TRIP_CARGO.collectors, outcome: TRIP_OUTCOME.flying, u: 0, back: false, flash: -1 })
    const at = (year: number): Partial<CivScene> => ({ ...put(0), trips: [], tripsDue: [trip(3, 100.5)], tripSys: id, tripLive: true, tripYear: year, tripPace: 0.1 })
    clearHandover()
    const hulls = [99.6, 100, 100.4].map((year) => (draw(at(year), 27000, home.index), yardMarks().filter((m) => m.kind === 'hull')))
    expect(hulls.map((h) => h.length)).toEqual([1, 1, 1])
    expect(hulls[0][0].built).toBeLessThan(hulls[1][0].built)
    const [hull] = hulls[2]
    draw({ ...at(100.501), trips: [{ ...trip(3, 100.5), u: 0.0001 }], tripsDue: [] }, 27000, home.index)
    const [ship] = allTripMarks()
    expect(Math.hypot(ship.x - hull.x, ship.y - hull.y)).toBeLessThan(2)
    expect(ship.len).toBeCloseTo(hull.len, 0)
  })

  describe('and a colony ship', () => {
    const leg = (u: number, more: Partial<CraftLeg> = {}): CraftLeg => ({ host: id, civ: 4, hue: 2, slot: home.index, dx: 0.8, dy: 0.6, u, inbound: false, far: 9, probe: false, ...more })
    const at = (u: number, clock: number, sites: YardSite[], more: Partial<CraftLeg> = {}) => {
      draw({ yards: new Map([[id, sites]]), craftLegs: [leg(u, more)], stationClock: clock }, 27000, home.index)
      return { ...legMarks()[0] }
    }
    const big = (came: number): YardSite => ({ slot: home.index, civ: 4, hue: 2, swarm: null, big: { came, left: Infinity, over: LAUNCH_IN_S } })

    test('leaves from the big slip its own launch puts there, all the way as from one that long stood', () => {
      const way = [0, 0.05, 0.1, 0.2, 0.3, 0.5, 0.8, 1]
      const stood = way.map((u) => at(u, 5 + u * 1.2, [big(-Infinity)]))
      const slip = yardDiscs()[0]
      expect(Math.hypot(stood[0].x - slip.x, stood[0].y - slip.y)).toBeLessThan(slip.r)
      expect(Math.hypot(stood[0].x - W / 2, stood[0].y - H / 2)).toBeGreaterThan(20)
      forgetWorks()
      draw({ yards: new Map([[id, []]]), stationClock: 4.98 }, 27000, home.index)
      way.forEach((u, k) => {
        const now = at(u, 5 + u * 1.2, [big(5)])
        expect(Math.hypot(now.x - stood[k].x, now.y - stood[k].y)).toBeLessThan(0.01)
        expect(now.len).toBeCloseTo(stood[k].len, 5)
      })
      expect(yardMarks().some((m) => m.kind === 'yard' && m.len > 5)).toBe(true)
    })

    test('starts slowly from the slip and gathers speed, so its leaving is seen up close', () => {
      const way = Array.from({ length: 73 }, (_, k) => at(k / 72, 5 + k / 60, [big(-Infinity)]))
      const step = way.slice(1).map((p, k) => Math.hypot(p.x - way[k].x, p.y - way[k].y))
      expect(step[0]).toBeLessThan(step[70] / 10)
      const slip = yardDiscs()[0]
      const near = way.filter((p) => Math.hypot(p.x - slip.x, p.y - slip.y) < H)
      expect(near.length).toBeGreaterThan(7)
      expect(way[6].len).toBeCloseTo(way[72].len, 5)
      expect(near).toContain(way[6])
    })

    test('keeps the side it bows to while its leg swings across the line of its slip', () => {
      const heads = Array.from({ length: 721 }, (_, k) => (k * Math.PI) / 360)
      const toward = (a: number, u: number) => at(u, 5 + u, [big(-Infinity)], { dx: Math.cos(a), dy: Math.sin(a) })
      const berth = toward(0, 0)
      const next = toward(0, 1e-4)
      const bow = Math.atan2(next.y - berth.y, next.x - berth.x)
      const against = (a: number): number => {
        const end = toward(a, 1)
        return Math.cos(Math.atan2(end.y - H / 2, end.x - W / 2) - bow)
      }
      const back = heads.reduce((best, a) => (against(a) < against(best) ? a : best))
      expect(against(back)).toBeLessThan(-0.999)
      const film = (from: number, to: number) => {
        forgetWorks()
        return Array.from({ length: 73 }, (_, k) => toward(from + ((to - from) * k) / 72, k / 72))
      }
      const { x, y } = toward(back, 1)
      const len = Math.hypot(x - W / 2, y - H / 2)
      for (const way of [film(back - 0.03, back + 0.05), film(back + 0.03, back - 0.05)]) {
        const step = way.slice(1).map((p, k) => [p.x - way[k].x, p.y - way[k].y])
        const jerk = step.slice(1).map((s, k) => Math.hypot(s[0] - step[k][0], s[1] - step[k][1]))
        expect(Math.max(...jerk)).toBeLessThan(len / 200)
        const aside = way.slice(0, 40).map((p) => Math.abs((p.y - berth.y) * Math.cos(bow) - (p.x - berth.x) * Math.sin(bow)))
        expect(Math.max(...aside)).toBeGreaterThan(len / 40)
      }
    })

    test('a probe, and one that arrives, have nothing to do with the slip', () => {
      for (const more of [{ probe: true }, { inbound: true }]) {
        const { x, y } = at(0, 5, [big(-Infinity)], more)
        expect(Math.hypot(x - W / 2, y - H / 2)).toBeLessThan(2)
      }
    })
  })

  describe('that goes', () => {
    const DT = 1 / 30
    const sum = (kind: 'yard' | 'hull'): number => yardMarks().filter((m) => m.kind === kind).reduce((s, m) => s + m.len, 0)
    /* Draws the yard from 20 s on, changed at 21, and tells its hulls and scaffolds at each step. */
    const film = (scene: (clock: number) => Partial<CivScene>): { hulls: number[]; yards: number[] } => {
      const out = { hulls: [] as number[], yards: [] as number[] }
      for (let f = 0; f < 120; f++) {
        const clock = 20 + f * DT
        draw({ ...put(1000), ...scene(clock), stationClock: clock }, 27000, home.index)
        out.hulls.push(sum('hull'))
        out.yards.push(sum('yard'))
      }
      return out
    }
    const smooth = (of: number[]): void => {
      for (let f = 1; f < of.length; f++) {
        expect(Math.abs(of[f] - of[f - 1])).toBeLessThan(0.12 * Math.max(...of))
      }
    }

    test('fades with every slip and hull when its swarm is done or lost', () => {
      const site = { ...yard, swarm: { came: -Infinity, left: 21 } }
      const { hulls, yards } = film((clock) => (clock < 21 ? {} : { craft: new Map(), yards: clock < 21 + EASE_S ? new Map([[id, [site]]]) : new Map() }))
      expect(hulls[0]).toBeGreaterThan(5)
      smooth(hulls)
      smooth(yards)
      expect(hulls.at(-1)).toBe(0)
      expect(yards.at(-1)).toBe(0)
    })

    test('fades where it was when its builders have moved to another world', () => {
      const next = spec.planets.find((p) => p !== home)!.index
      const { hulls, yards } = film((clock) => (clock < 21 ? {} : { craft: new Map([[id, { ...flying, builderSeat: next }]]), yards: new Map([[id, [{ ...yard, swarm: { came: -Infinity, left: 21 } }, { ...yard, slot: next, swarm: { came: 21, left: Infinity } }]]]) }))
      smooth(hulls)
      smooth(yards)
    })

    test('gives way by degrees to the yard of another people over the same world', () => {
      const theirs = { slot: home.index, civ: 9, hue: 5, swarm: null, big: HERE }
      const { hulls, yards } = film((clock) => (clock < 21 ? { craft: new Map(), yards: new Map([[id, [theirs]]]) } : { yards: new Map([[id, [theirs, { ...yard, swarm: { came: 21, left: Infinity } }]]]) }))
      expect(yards[0]).toBeGreaterThan(5)
      smooth(yards)
      smooth(hulls)
      expect(yardMarks().filter((m) => m.kind === 'yard')).toHaveLength(1)
      const back = film((clock) => (clock < 21 ? { yards: new Map([[id, [theirs, yard]]]) } : { craft: new Map(), yards: new Map([[id, [theirs]]]) }))
      smooth(back.yards)
      smooth(back.hulls)
      expect(back.yards.at(-1)).toBeGreaterThan(5)
    })
  })
})

test('a rare sight flies round its world, and names keep clear of it', () => {
  const sight = { kind: SIGHT.fleet, slot: home.index, civ: 4, hue: 2, odd: null, ships: 4, came: -Infinity, left: Infinity }
  expect(draw({ sights: new Map([[id, sight]]) }, 9000, home.index).n).toBeGreaterThan(0)
  expect(sightMarks()).toHaveLength(4)
  expect(worksDiscs().length).toBeGreaterThan(0)
  expect(worksDiscs().every((d) => d.soft === true)).toBe(true)
})

test('a moon\'s globe is handed the base on it, by its planet\'s own index', () => {
  const base = { grown: 0.2, lit: 1, hue: 2, ruined: false }
  const asked: number[][] = []
  const at = spec.planets.indexOf(home)
  const input = { spec, starSeed: 9, look: undefined, moonBase: (slot: number, moon: number) => (asked.push([slot, moon]), base) } as unknown as CloseInput
  expect(moonPrep(input, at, 0, 250, 'rocky' as never).colony).toBe(base)
  expect(asked).toEqual([[home.index, 0]])
  expect(moonPrep({ ...input, moonBase: undefined }, at, 0, 250, 'rocky' as never).colony).toBeNull()
})

describe('from the tables', () => {
  const person = (p: Partial<CivInfo>): CivInfo => ({ id: 1, parent: -1, stage: STAGE.spacefaring, stageYear: YEAR - 1000, born: YEAR - 1e4, homeHost: 110, slot: 2, seatHost: 110, seatSlot: 2, homeSys: 10, pattern: -1, peak: 1, lights: 1, galaxy: -1, cover: 0.55, P: 0.5, flags: 0, ring: 0, ...p }) as CivInfo
  const row = (wars: number): WorldRow => ({ civ: 1, sysId: 10, slot: 2, stage: STAGE.spacefaring, wars, bits: 0, ended: -1 }) as WorldRow

  function layerOf(): { layer: CivLayer; rows: (next: WorldRow[]) => void; ships: () => number } {
    const layer = new CivLayer()
    let rows: WorldRow[] = [row(0)]
    Object.assign(layer.book, { read: () => false, sysOfHost: (host: number) => host - 100, worldYear: YEAR })
    layer.book.civs.set(1, person({}))
    layer.worldWatch = { get rows() { return rows }, watched: null, detailOf: () => null }
    const { guardScene } = layer as unknown as { guardScene: GuardScene }
    const ships = (): number => (guardScene.sync(layer.book, layer.hues, null, 0, true), guardScene.sites.get(10)?.[0].ships.length ?? 0)
    return { layer, rows: (next) => (rows = next), ships }
  }

  test('a war that starts in the world rows alone brings its ships', () => {
    const { layer, rows, ships } = layerOf()
    layer.observe({} as FrameData, 1)
    expect(ships()).toBe(0)
    rows([row(1)])
    layer.observe({} as FrameData, 2)
    expect(ships()).toBe(4)
  })

  test('with motion reduced, or paused from the start, no tank station stands behind its giant in any year', () => {
    const at = { x: 0, y: 0, z: 0 }
    const view = { count: 0, kind: new Uint8Array(0), x: new Float64Array(0), y: new Float64Array(0), radius: new Float32Array(0), sysId: new Float64Array(0), id: new Float64Array(0) }
    for (let k = 0; k < 200; k++) {
      for (const still of [true, false]) {
        const { layer } = layerOf()
        const year = YEAR + k * 9_770
        Object.assign(layer.book, { worldYear: year })
        layer.fx.clock.note(year, still ? 1000 : 0, 0)
        const input = { view, camera: new Camera(), far: 0, system: 1e9, selected: -1, still } as unknown as CivSceneInput
        layer.scene({ ...input, at: 0 })
        const { mineClock } = layer.scene({ ...input, at: 0.2 })!
        for (let seed = 1; seed <= 5; seed++) {
          placeAt(seed, depotTurn(seed, mineClock), heightAt(0), at)
          expect(at.z).toBeGreaterThanOrEqual(0)
        }
      }
    }
  })

  test('the seat\'s first moon has a base, a world that is no seat none', () => {
    const { layer } = layerOf()
    layer.book.civs.set(1, person({ stage: STAGE.starfaring, stageYear: YEAR - 1e6, ring: 1 }))
    expect(layer.moonBaseAt(10, 2, 0)).toMatchObject({ lit: 1, ruined: false })
    expect(layer.moonBaseAt(10, 3, 0)).toBeNull()
    expect(layer.moonBaseAt(11, 2, 0)).toBeNull()
  })
})
