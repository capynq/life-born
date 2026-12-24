import { beforeEach, describe, expect, test } from 'bun:test'
import { ART_SCALE } from '../src/config'
import { Kind } from '../src/sim/bodies'
import { Camera, systemViewAlpha } from '../src/render/camera'
import { CloseRigs, buildCloseScene, type CloseScene } from '../src/render/closeScene'
import { Z0 } from '../src/render/closeup'
import { addDisc, addRing, clearDiscs, onDisc, passOver } from '../src/render/craftDiscs'
import { forgetLanes } from '../src/render/craftLane'
import { layRound, layWay, newLay, newWay, passesOutside, windA, windB } from '../src/render/craftWay'
import { allTripMarks, clearCraftMarks, flowMarks } from '../src/render/craftMarks'
import { Framebuffer } from '../src/render/framebuffer'
import { moonPathsPx } from '../src/render/moonLayout'
import { C } from '../src/render/palette'
import { moonAnchorInto, planetAnchorInto, type Point } from '../src/render/planetGeometry'
import { SceneRenderer } from '../src/render/scene'
import { collectSystems } from '../src/render/sceneSystems'
import type { SystemRoster } from '../src/render/sceneState'
import { HOP_BEND, LEG_MIN_PX, LEG_REACH } from '../src/render/sceneTraffic.constants'
import { drawSystemTraffic } from '../src/render/sceneTraffic'
import { shipPx } from '../src/render/ships/shipSize'
import { PURPOSE } from '../src/render/ships/ships.constants'
import { emptyScene, type CivScene } from '../src/render/territoryScene'
import { clearHandover } from '../src/render/trafficHandover'
import type { CraftLeg, SystemCraft, TripCraft } from '../src/render/trafficTypes'
import { drawnOffsetInto, drawnOrbitRadius, systemOfStar, type Offset, type SystemSpec } from '../src/systems'
import { TRIP_CARGO, TRIP_KIND, TRIP_OUTCOME } from '../src/systems/civ/trips.constants'
import { pairDisplayOf, pairKeepsPlanet } from '../src/systems/pairDisplay'

/* Craft over time, by direction, in pairs and under a followed body (LB-141, LB-143). */

const W = 427
const H = 267
const SEED = 5
const STEP_S = 0.02
const FLY_S = 240
const JUMP_PX = 8
const SURGE_PX = 2
/* Years a second: the rows fly on the slow clock, the flow keeps the lanes on the fast one. */
const SLOW = 0.005
const PACE = 0.25
const TRIP_YEARS = 5
const FAST = 100
const ROW_YEARS = TRIP_YEARS / 60

const seat = (spec: SystemSpec) => spec.planets.find((p) => p.moons.length >= 2 && p.composition === 'rocky') ?? spec.planets.find((p) => p.moons.length >= 2)

function viewOf(id: number, pair: boolean) {
  const view = { count: 1, kind: new Uint8Array([Kind.Star]), x: new Float64Array([0]), y: new Float64Array([0]), radius: new Float64Array([0.4]), mass: new Float64Array([12]), id: new Float64Array([id]), flags: new Uint8Array([0]), sysId: new Float64Array([id]) }
  return pair ? { ...view, pairStage: new Uint8Array([1]), pairMassA: new Float64Array([12]), pairMassB: new Float64Array([6]), pairSep: new Float64Array([0.05]) } : view
}

function stageOf(id: number, pair = false) {
  const spec = systemOfStar(SEED, id)
  const display = pair ? pairDisplayOf(SEED, id, 1, 12, 6, 0.05)! : null
  const kept = display === null ? spec.planets : spec.planets.filter((p) => pairKeepsPlanet(display, p))
  const home = seat(spec) !== undefined && kept.includes(seat(spec)!) ? seat(spec)! : kept[0]
  return { id, spec, home, other: kept.find((p) => p !== home)!, kept: kept.length, regime: display?.regime ?? 'single', view: viewOf(id, pair) }
}

type Stage = ReturnType<typeof stageOf>

function firstSingle(): Stage {
  for (let id = 9001; ; id++) {
    const spec = systemOfStar(SEED, id)
    if (seat(spec) !== undefined && spec.planets.length >= 4) {
      return stageOf(id)
    }
  }
}

function firstPair(close: boolean): Stage {
  for (let id = 100; ; id++) {
    const spec = systemOfStar(SEED, id)
    if (spec.planets.length >= 3 && (pairDisplayOf(SEED, id, 1, 12, 6, 0.05)!.regime === 'close') === close) {
      const stage = stageOf(id, true)
      if (stage.kept >= 2) {
        return stage
      }
    }
  }
}

const single = firstSingle()
const { roster } = new SceneRenderer(W, H, SEED) as unknown as { roster: SystemRoster }
const fb = new Framebuffer(W, H)

const craftOf = (s: Stage): SystemCraft => ({ sysId: s.id, civ: 4, hue: 2, seat: s.home.index, hops: 2, busy: 2, habitats: 12, ring: 1, builders: 4, builderCiv: 4, builderHue: 2, builderSeat: s.home.index, swarm: 0.4 })

interface Flown {
  craft?: SystemCraft
  flow?: number
  pace?: number
  year?: number
  trips?: TripCraft[]
  legs?: CraftLeg[]
}

function sceneOf(s: Stage, { craft, flow = 0, pace = PACE, year = 101, trips = [], legs = [] }: Flown): CivScene {
  const civ = emptyScene()
  Object.assign(civ, { craft: craft === undefined ? new Map() : new Map([[s.id, craft]]), craftAlpha: 1, craftPace: pace, swarmSpin: flow, trips, tripSys: trips.length > 0 ? s.id : -1, tripLive: true, tripYear: year, tripPace: pace, craftLegs: legs })
  return civ
}

const trip = (s: Stage, n: number, u: number, r: Partial<TripCraft> = {}): TripCraft => ({ id: n, civ: 4, kind: TRIP_KIND.hop, fromSlot: s.home.index, fromMoon: -1, toSlot: s.other.index, toSub: -1, depart: 101, arrive: 101 + TRIP_YEARS, cargo: TRIP_CARGO.ore, outcome: TRIP_OUTCOME.flying, u, back: false, flash: -1, ...r })

/* Where the camera looks: a planet, or one of its moons. */
function cameraAt(s: Stage, zoom: number, t: number, planet = s.home.index, moon = -1): Camera {
  const camera = new Camera()
  camera.setView(W, H)
  camera.maxZoom = 1e7
  camera.zoom = zoom
  const p = s.spec.planets.find((q) => q.index === planet)!
  const at: Point = { x: 0, y: 0 }
  planetAnchorInto(at, 0, 0, zoom, p, t)
  if (moon >= 0) {
    moonAnchorInto(at, at.x, at.y, moonPathsPx(s.spec, p, zoom, [])[moon], p.moons[moon], t)
  }
  camera.x = at.x / zoom
  camera.y = at.y / zoom
  return camera
}

function draw(s: Stage, civ: CivScene, camera: Camera, t: number, close?: CloseScene): number {
  collectSystems(roster, s.view, camera, systemViewAlpha(camera.zoom * ART_SCALE), () => s.spec, SEED, {} as never)
  return drawSystemTraffic(fb, { epoch: 'cosmos', time: 100, realTime: 3, systemTime: t, showDarkMatter: false, civ, close }, { roster, camera, view: s.view, seed: SEED, alpha: 1 })
}

function lit(): number {
  let n = 0
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      n += fb.get(x, y) === C.void ? 0 : 1
    }
  }
  return n
}

interface Seen {
  x: number
  y: number
  len: number
  hidden: boolean
}

function marksNow(): Map<string, Seen> {
  const out = new Map<string, Seen>()
  for (const m of flowMarks()) {
    out.set(`${m.lane}:${m.id}`, { x: m.x, y: m.y, len: m.len, hidden: m.hidden })
  }
  for (const m of allTripMarks()) {
    out.set(`trip ${m.trip.id}`, { x: m.x, y: m.y, len: m.len, hidden: m.hidden })
  }
  return out
}

const inView = (m: Seen): boolean => m.x > 0 && m.y > 0 && m.x < W && m.y < H

/* 24 rows flying one after another, both ways, as the worker's clock runs on. */
function rowsAt(s: Stage, year: number): TripCraft[] {
  return Array.from({ length: 24 }, (_, k) => {
    const from = 101 - TRIP_YEARS + (k * TRIP_YEARS) / 24
    const cycle = Math.floor((year - from) / TRIP_YEARS)
    const depart = from + cycle * TRIP_YEARS
    const ends = k % 2 === 0 ? {} : { fromSlot: s.other.index, toSlot: s.home.index }
    return trip(s, k + 1 + 24 * cycle, (year - depart) / TRIP_YEARS, { depart, arrive: depart + TRIP_YEARS, ...ends })
  })
}

/* Minutes of flying at one zoom, the flow and the rows handing the lanes to each other: the jumps, steps over JUMP_PX from a craft that was not already flying about that fast. A way wound far round its star by fast planets can carry a craft smoothly past JUMP_PX a step. */
function fly(s: Stage, zoom: number): { jumps: string[]; flowSeen: number; rowsSeen: number } {
  const jumps: string[] = []
  let flowSeen = 0
  let rowsSeen = 0
  let before = new Map<string, Seen>()
  const steps = new Map<string, number>()
  for (let k = 0; k * STEP_S < FLY_S; k++) {
    const s0 = k * STEP_S
    const t = 3 + s0
    const year = 101 + s0 * ROW_YEARS
    const pace = s0 < FLY_S / 3 || s0 > (2 * FLY_S) / 3 ? FAST : SLOW
    draw(s, sceneOf(s, { craft: craftOf(s), flow: 7 + s0, pace, year, trips: rowsAt(s, year) }), cameraAt(s, zoom, t), t)
    const now = marksNow()
    for (const [key, is] of now) {
      const was = before.get(key)
      if (key.startsWith('trip')) {
        rowsSeen++
      } else {
        flowSeen++
      }
      if (was === undefined) {
        steps.delete(key)
        continue
      }
      const d = Math.hypot(is.x - was.x, is.y - was.y)
      const last = steps.get(key) ?? 0
      steps.set(key, d)
      if (was.hidden || is.hidden || !inView(is)) {
        continue
      }
      if (d > JUMP_PX && d - last > SURGE_PX) {
        jumps.push(`${key} at ${s0.toFixed(2)} s: ${d.toFixed(1)}`)
      }
    }
    before = now
  }
  return { jumps, flowSeen, rowsSeen }
}

beforeEach(() => {
  clearHandover()
  clearCraftMarks()
  forgetLanes()
})

describe('over minutes of flying, no craft jumps', () => {
  const stages: [string, Stage][] = [
    ['one star', single],
    ['a close pair', firstPair(true)],
    ['a wide pair', firstPair(false)],
  ]
  for (const [name, stage] of stages) {
    test(`${name}, through a change of clock and back`, () => {
      for (const zoom of [200, 2000, 8000]) {
        clearHandover()
        forgetLanes()
        const { jumps, flowSeen, rowsSeen } = fly(stage, zoom)
        expect(jumps).toEqual([])
        expect(flowSeen).toBeGreaterThan(1000)
        expect(rowsSeen).toBeGreaterThan(1000)
      }
    }, 120000)
  }
})

describe('a real trip', () => {
  const off = (m: Point, s: Stage, slot: number, zoom: number): number => {
    const camera = cameraAt(s, zoom, 3)
    const at: Point = { x: 0, y: 0 }
    planetAnchorInto(at, camera.worldToScreenX(0), camera.worldToScreenY(0), zoom, s.spec.planets.find((p) => p.index === slot)!, 3)
    return Math.hypot(m.x - at.x, m.y - at.y)
  }

  test('leaves its own origin whatever flies the other way', () => {
    const { home, other } = single
    const out = trip(single, 1, 0.2)
    const homeward = trip(single, 2, 0.2, { fromSlot: other.index, toSlot: home.index })
    const places: Point[] = []
    for (const rows of [[out, homeward], [homeward], [homeward, out]]) {
      clearHandover()
      forgetLanes()
      draw(single, sceneOf(single, { trips: rows }), cameraAt(single, 200, 3), 3)
      for (const m of allTripMarks()) {
        expect(off(m, single, m.trip.fromSlot, 200)).toBeLessThan(off(m, single, m.trip.toSlot, 200))
      }
      const mark = allTripMarks().find((m) => m.trip.id === 2)!
      places.push({ x: mark.x, y: mark.y })
    }
    expect(places[1]).toEqual(places[0])
    expect(places[2]).toEqual(places[0])
  })

  test('is lost where its craft was', () => {
    for (const zoom of [200, 2000, 8000]) {
      const rows = Array.from({ length: 12 }, (_, k) => trip(single, k + 1, (k + 0.5) / 12))
      const camera = cameraAt(single, zoom, 3)
      draw(single, sceneOf(single, { trips: rows }), camera, 3)
      const flying = allTripMarks().map((m) => ({ x: m.x, y: m.y, hidden: m.hidden }))
      fb.clear(C.void)
      draw(single, sceneOf(single, { trips: rows.map((r) => ({ ...r, flash: 0 })) }), camera, 3)
      const lost = allTripMarks()
      expect(lost.map((m) => [m.x, m.y])).toEqual(flying.map((m) => [m.x, m.y]))
      for (const [k, m] of lost.entries()) {
        if (inView(m)) {
          expect(m.hidden).toBe(flying[k].hidden)
          if (!m.hidden) {
            expect(fb.get(Math.floor(m.x), Math.floor(m.y))).not.toBe(C.void)
          }
        }
      }
    }
  })

  test('does not pop at the edge of the screen: it leaves it a few pixels at a time', () => {
    const { home, other } = single
    for (const rows of [[trip(single, 1, 0.5)], [trip(single, 2, 0.5, { fromSlot: other.index, toSlot: home.index })]]) {
      clearHandover()
      forgetLanes()
      const civ = sceneOf(single, { trips: rows })
      const camera = cameraAt(single, 27000, 3)
      draw(single, civ, camera, 3)
      const [mark] = allTripMarks()
      const x0 = camera.x + (mark.x - 40) / camera.zoom
      camera.y += (mark.y - H / 2) / camera.zoom
      for (const side of [1, -1]) {
        let last = 0
        for (let at = 40; at > -200; at--) {
          camera.x = x0 + (side > 0 ? 40 - at : 40 - (W - at)) / camera.zoom
          fb.clear(C.void)
          draw(single, civ, camera, 3)
          const pixels = lit()
          if (pixels === 0) {
            expect(last).toBeLessThanOrEqual(6)
          }
          last = pixels
        }
        expect(last).toBe(0)
      }
    }
  })
})

describe('a launch', () => {
  test('flies its leg at an even speed, the same share of it at every zoom', () => {
    const { home, spec, id } = single
    const dx = 0.6
    const dy = -0.8
    for (const zoom of [600, 1500, 4000, 12000]) {
      for (const u of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        const from: Point = { x: 0, y: 0 }
        planetAnchorInto(from, 0, 0, zoom, home, 3)
        const reach = Math.max(LEG_MIN_PX, LEG_REACH * Math.max(...spec.planets.map((p) => drawnOrbitRadius(p.x) * zoom)))
        const len = Math.hypot(dx * reach - from.x, dy * reach - from.y)
        const ux = (dx * reach - from.x) / len
        const uy = (dy * reach - from.y) / len
        const camera = cameraAt(single, zoom, 3)
        camera.x = (from.x + ux * len * u) / zoom
        camera.y = (from.y + uy * len * u) / zoom
        fb.clear(C.void)
        draw(single, sceneOf(single, { legs: [{ host: id, civ: 4, hue: 2, slot: home.index, dx, dy, u, inbound: false, far: 9, probe: false }] }), camera, 3)
        let nose = -Infinity
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            if (fb.get(x, y) !== C.void) {
              nose = Math.max(nose, (x + 0.5 - W / 2) * ux + (y + 0.5 - H / 2) * uy)
            }
          }
        }
        expect(Math.abs(nose - shipPx(PURPOSE.colony, zoom) / 2)).toBeLessThan(4)
      }
    }
  })
})

describe('a ringed world', () => {
  test('hides a craft behind the far half of its ring, and nothing before the near half', () => {
    clearDiscs()
    const disc = addDisc(100, 100, 30)
    addRing(disc, { inner: 1.4, outer: 2.1, tilt: 0.7, gapInner: 1.7, gapOuter: 1.75, seed: 9 })
    const hidden = (dy: number): number => {
      let n = 0
      for (let y = 40; y < 70; y++) {
        n += onDisc(100, dy < 0 ? y : 200 - y) ? 1 : 0
      }
      return n
    }
    expect(hidden(-1)).toBeGreaterThan(3)
    expect(hidden(1)).toBe(0)
    passOver(disc)
    expect(hidden(-1)).toBe(0)
    passOver(-1)
  })
})

describe('the camera taking up another body', () => {
  test('moves no craft: the close-up puts its worlds where the lanes have them', () => {
    const { home, other, spec, id } = single
    const civ = sceneOf(single, { craft: craftOf(single), flow: 7, trips: rowsAt(single, 103), year: 103 })
    const subjects = [
      { planet: home.index, moon: -1 },
      { planet: home.index, moon: 0 },
      { planet: home.index, moon: 1 },
      { planet: other.index, moon: -1 },
    ]
    const rigs = new CloseRigs()
    const offset: Offset = { dx: 0, dy: 0 }
    let compared = 0
    for (const zoom of [1.5 * Z0, 6 * Z0, 30 * Z0]) {
      for (const subject of subjects) {
        const p = spec.planets[subject.planet]
        drawnOffsetInto(offset, p.x, p.e, p.omega, p.m0, p.period, 3)
        const camera = cameraAt(single, zoom, 3, subject.planet, subject.moon)
        const close = buildCloseScene(rigs, { starId: id, spec, starSeed: 1, planetIndex: subject.planet, moonIndex: subject.moon, mass: 12, zoom, time: 3, viewW: W, viewH: H })!
        clearHandover()
        draw(single, civ, camera, 3)
        const mapped = marksNow()
        draw(single, civ, camera, 3, close)
        for (const [key, is] of marksNow()) {
          const was = mapped.get(key)
          if (was === undefined) {
            /* A rung the lane's new length only just makes room for is still a speck. */
            expect(is.len).toBeLessThan(1.2)
          } else if (inView(is)) {
            compared++
            expect(Math.hypot(is.x - was.x, is.y - was.y)).toBeLessThan(1.5)
          }
        }
      }
    }
    expect(compared).toBeGreaterThan(100)
  }, 60000)
})

/* The flow clock stands, so a craft keeps its share of its trip and only the worlds, at a fast clock, move it. */
describe('at a fast clock a craft wound past a turn fades out and never switches its way', () => {
  const FRAMES = 900
  for (const rate of [8, 64]) {
    for (const [name, s] of [
      ['one star', single],
      ['a wide pair', firstPair(false)],
    ] as [string, Stage][]) {
      test(`${name} at ${rate}x`, () => {
        const jumps: string[] = []
        const popped: string[] = []
        const seen = new Map<string, { at: Seen; step: number | null; most: number }>()
        const gone = new Set<string>()
        const camera = new Camera()
        camera.setView(W, H)
        camera.zoom = 400
        for (let k = 0; k < FRAMES; k++) {
          const t = 3 + (k * rate) / 30
          draw(s, sceneOf(s, { craft: craftOf(s), flow: 7 }), camera, t)
          const now = marksNow()
          for (const [key, was] of seen) {
            if (!now.has(key)) {
              if (was.at.len > 0.25 * was.most) {
                popped.push(`${key} in frame ${k}: ${was.at.len.toFixed(1)} of ${was.most.toFixed(1)}`)
              }
              gone.add(key)
              seen.delete(key)
            }
          }
          for (const [key, is] of now) {
            expect(gone.has(key)).toBe(false)
            const was = seen.get(key)
            const d = was === undefined ? null : Math.hypot(is.x - was.at.x, is.y - was.at.y)
            if (d !== null && was !== undefined && was.step !== null && !is.hidden && !was.at.hidden && inView(is) && d > JUMP_PX && d > 2 * was.step + JUMP_PX) {
              jumps.push(`${key} in frame ${k}: ${d.toFixed(1)} after ${was.step.toFixed(1)}`)
            }
            seen.set(key, { at: is, step: d, most: Math.max(is.len, was?.most ?? 0) })
          }
        }
        expect(jumps.slice(0, 5)).toEqual([])
        expect(popped.slice(0, 5)).toEqual([])
        expect(gone.size).toBeGreaterThan(0)
      })
    }
  }
})

describe('a lane goes round the other star of a pair', () => {
  const A = { x: 60, y: 0, r: 3 }
  const B = { x: -20, y: 90, r: 4 }
  const TURN = Math.atan2(B.y, B.x)
  const R = 8

  /* The points of the arc between the two rounds, with the other star `d` out at a bearing half way. */
  function arcPast(d: number, outside?: boolean) {
    const l = newLay()
    Object.assign(l.past, { x: d * Math.cos(TURN / 2), y: d * Math.sin(TURN / 2), r: R })
    l.sun = 6
    layRound(l, A, B, 0, 0, TURN, HOP_BEND, 1.3)
    const side = outside ?? passesOutside(l)
    const w = layWay(newWay(), l, windA(l), windB(l), side)
    const points: [number, number][] = []
    for (let i = 0; i < w.n; i++) {
      if (w.at[i] === -1) {
        points.push([w.x[i], w.y[i]])
      }
    }
    return { side, past: l.past, points }
  }

  test('on the side that misses it, clear of its disc', () => {
    for (const d of [40, 55, 70, 85, 100, 120]) {
      const { past, points } = arcPast(d)
      expect(points.length).toBeGreaterThan(10)
      for (const [x, y] of points) {
        expect(Math.hypot(x - past.x, y - past.y)).toBeGreaterThan(R)
      }
    }
    expect(arcPast(50).side).toBe(true)
    expect(arcPast(110).side).toBe(false)
  })

  test('moving without a step as the other star moves, once the side is taken', () => {
    for (const outside of [false, true]) {
      let before = arcPast(30, outside).points
      for (let d = 30.25; d <= 140; d += 0.25) {
        const now = arcPast(d, outside).points
        for (let i = 0; i < now.length; i++) {
          expect(Math.hypot(now[i][0] - before[i][0], now[i][1] - before[i][1])).toBeLessThan(2)
        }
        before = now
      }
    }
  })
})
