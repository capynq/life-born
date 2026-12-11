import { describe, expect, test } from 'bun:test'
import { CivLayer, type CivSceneInput } from '../src/app/civLayer'
import { CivClock } from '../src/app/civClock'
import { dotCountOf, dotPlace, flowMulOf, phaseOf, transferOf } from '../src/app/civFlow'
import { evictLatest, flightProgress, isStreak, type Flight } from '../src/app/civFlight'
import { FLOW_DASH_PX, FLOW_MAX_DOTS, FLOW_MAX_PER_ROUTE, FLOW_SPEED_PX, MAX_FLIGHTS, SHORT_FLIGHT_S, STREAK_LIFE_S } from '../src/app/civTraffic.constants'
import { RULES } from '../src/app/zoomLadder'
import { CIV_LIGHT_COLUMNS, CIV_ROW_COLUMNS } from '../src/features/civs/frame'
import { Camera } from '../src/render/camera'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { PATTERN } from '../src/systems/civ/patterns'
import type { FrameData } from '../src/worker/protocol'
import { lightTable } from './helpers/civLights'

interface Star {
  id: number
  sys: number
  x: number
  y: number
}

const STARS: Star[] = [
  { id: 10, sys: 100, x: -20, y: 0 },
  { id: 11, sys: 101, x: -14, y: 2 },
  { id: 12, sys: 102, x: 14, y: -2 },
  { id: 13, sys: 103, x: 20, y: 0 },
  { id: 14, sys: 104, x: 0, y: 12 },
]

function civRow(id: number, pattern = -1): number[] {
  const row = new Array<number>(CIV_ROW_COLUMNS).fill(0)
  row[0] = id
  row[1] = -1
  row[2] = 10
  row[4] = 100
  row[6] = 4
  row[9] = 3
  row[13] = pattern
  return row
}

function light(sys: number, host: number, civ: number, stock: number, links: number[] = []): number[] {
  const l = [...links, -1, -1, -1, -1].slice(0, 4)
  const row = [sys, host, civ, 1, stock, 0, 0, ...l, -1, 0, 0, 0, 0]
  expect(row.length).toBe(CIV_LIGHT_COLUMNS)
  return row
}

function frameOf(stars: readonly Star[], rows: number[][], lights: number[][], ships: number[][], worldYear: number, yearsPerSecond: number): FrameData {
  return {
    count: stars.length,
    id: Int32Array.from(stars.map((s) => s.id)),
    sysId: Int32Array.from(stars.map((s) => s.sys)),
    kind: Uint8Array.from(stars.map(() => 2)),
    x: Float64Array.from(stars.map((s) => s.x)),
    y: Float64Array.from(stars.map((s) => s.y)),
    civRows: Float64Array.from(rows.flat()),
    civEpitaphs: new Float64Array(0),
    civAsks: new Float64Array(0),
    civLights: lightTable(lights),
    civShips: Float64Array.from(ships.flat()),
    worldYear,
    speed: yearsPerSecond / YEARS_PER_GAME_SECOND,
    paceScale: 1,
  } as unknown as FrameData
}

function cameraAt(zoom: number): Camera {
  const camera = new Camera()
  camera.setView(200, 120)
  camera.x = 0
  camera.y = 0
  camera.zoom = zoom
  return camera
}

const viewOf = (frame: FrameData): CivSceneInput['view'] => ({ count: frame.count, kind: new Uint8Array(frame.count), x: frame.x, y: frame.y, radius: new Float32Array(frame.count), sysId: frame.sysId, id: frame.id })
const inputOf = (frame: FrameData, at: number, still = false): CivSceneInput => ({ view: viewOf(frame), camera: cameraAt(3), at, far: 0, system: 0, selected: -1, still })

const SPAN = 50_000
const ship = (launch = 0, arrive = SPAN): number[] => [1, 100, 104, launch, arrive, 0]

/* The ship's place on its path (0 to 1) in the scene's first ship mark, or NaN when none is drawn. */
function placeOf(layer: CivLayer, frame: FrameData, at: number, still = false): number {
  const scene = layer.scene(inputOf(frame, at, still))!
  if (scene.ships.length === 0) {
    return Number.NaN
  }
  const camera = cameraAt(3)
  const from = camera.worldToScreenX(-20)
  const to = camera.worldToScreenX(0)
  return (scene.ships[0] - from) / (to - from)
}

const oneCiv = (ships: number[][], worldYear: number, rate: number, extra: number[][] = []): FrameData => frameOf(STARS, [civRow(1)], [light(100, 10, 1, 10), ...extra], ships, worldYear, rate)

describe('a ship flies its real flight', () => {
  const flight = (over: Partial<Flight> = {}): Flight => ({ civ: 1, from: 100, to: 104, launch: 1000, arrive: 3000, probe: false, born: 0, streak: false, ...over })

  test('its place is (year - launch) / (arrive - launch): at launch, the middle and arrival', () => {
    const f = flight()
    expect(flightProgress(f, 1000, 5)).toBe(0)
    expect(flightProgress(f, 2000, 5)).toBe(0.5)
    expect(flightProgress(f, 3000, 5)).toBe(1)
    expect(flightProgress(f, 9000, 5)).toBe(1)
    expect(flightProgress(f, 0, 5)).toBe(0)
  })

  test('a flight under the short-flight bound is a streak; a stopped clock never is', () => {
    expect(isStreak(SHORT_FLIGHT_S * 100 - 1, 100)).toBe(true)
    expect(isStreak(SHORT_FLIGHT_S * 100 + 1, 100)).toBe(false)
    expect(isStreak(1e5, 0)).toBe(false)
    expect(isStreak(1e5, Number.NaN)).toBe(false)
  })

  test('a streak shows for its wall-time glide and is never ahead of its real place', () => {
    const f = flight({ streak: true, born: 10 })
    expect(flightProgress(f, 9e9, 10)).toBe(0)
    expect(flightProgress(f, 9e9, 10 + STREAK_LIFE_S / 2)).toBeCloseTo(0.5, 9)
    expect(flightProgress(f, 9e9, 10 + STREAK_LIFE_S)).toBe(1)
    expect(flightProgress(f, 1500, 99)).toBe(0.25)
  })

  test('the layer places a ship at its real fraction on the world clock', () => {
    for (const fraction of [0.1, 0.5, 0.9]) {
      const layer = new CivLayer()
      const frame = oneCiv([ship()], fraction * SPAN, 1000)
      layer.observe(frame, 0)
      expect(placeOf(layer, frame, 0)).toBeCloseTo(fraction, 2)
    }
  })

  test('between frames the clock carries on by the commanded rate, and a paused game stands still', () => {
    const run = new CivLayer()
    const frame = oneCiv([ship()], 0.5 * SPAN, 1000)
    run.observe(frame, 0)
    const start = placeOf(run, frame, 0)
    const later = placeOf(run, frame, 0.2)
    expect(later - start).toBeCloseTo((1000 * 0.2) / SPAN, 3)
    const paused = new CivLayer()
    const still = oneCiv([ship()], 0.5 * SPAN, 0)
    paused.observe(still, 0)
    const a = placeOf(paused, still, 0)
    expect(placeOf(paused, still, 0.2)).toBe(a)
    expect(placeOf(paused, still, 30)).toBe(a)
    expect(a).toBeCloseTo(0.5, 2)
  })

  test('at a fast clock a flight is the short streak: it starts at the launch, glides, and stands while paused', () => {
    const layer = new CivLayer()
    const frame = oneCiv([ship()], 0.9 * SPAN, 1e7)
    layer.observe(frame, 0)
    expect(placeOf(layer, frame, 0)).toBeCloseTo(0, 2)
    for (let t = 0.1; t < STREAK_LIFE_S / 2; t += 0.1) {
      layer.observe(frame, t)
      layer.scene(inputOf(frame, t))
    }
    layer.observe(frame, STREAK_LIFE_S / 2)
    expect(placeOf(layer, frame, STREAK_LIFE_S / 2)).toBeCloseTo(0.5, 1)
    expect(layer.fx.flights.size).toBe(1)
    const held = oneCiv([ship()], 0.9 * SPAN, 0)
    layer.observe(held, STREAK_LIFE_S / 2 + 0.1)
    expect(placeOf(layer, held, STREAK_LIFE_S / 2 + 3)).toBeCloseTo(0.5, 1)
    for (let t = STREAK_LIFE_S / 2 + 3.1; t < STREAK_LIFE_S + 3.5; t += 0.1) {
      layer.observe(frame, t)
      layer.scene(inputOf(frame, t))
    }
    expect(layer.fx.flights.size).toBe(0)
  })

  test('a row that leaves the table keeps flying from its own years until it arrives', () => {
    const layer = new CivLayer()
    const first = oneCiv([ship()], 0.3 * SPAN, 1000)
    layer.observe(first, 0)
    const gone = oneCiv([], 0.4 * SPAN, 1000)
    layer.observe(gone, 1)
    expect(layer.fx.flights.size).toBe(1)
    expect(placeOf(layer, gone, 1)).toBeCloseTo(0.4, 2)
    const after = oneCiv([], 1.1 * SPAN, 1000)
    layer.observe(after, 2)
    layer.scene(inputOf(after, 2))
    expect(layer.fx.flights.size).toBe(0)
  })

  test('over the cap the latest arrivals go first, the incoming row included', () => {
    const flights = new Map<string, Flight>()
    for (let k = 0; k < MAX_FLIGHTS + 40; k++) {
      flights.set(`f${k}`, { civ: 1, from: 1, to: 2, launch: 0, arrive: (k * 37) % 1000, probe: false, born: 0, streak: false })
    }
    evictLatest(flights, MAX_FLIGHTS)
    expect(flights.size).toBe(MAX_FLIGHTS)
    const kept = [...flights.values()].map((f) => f.arrive)
    const dropped = Array.from({ length: MAX_FLIGHTS + 40 }, (_, k) => (k * 37) % 1000).filter((_, k) => !flights.has(`f${k}`))
    expect(Math.min(...dropped)).toBeGreaterThanOrEqual(Math.max(...kept))
  })

  test('a world year that goes backwards clears the flights', () => {
    const layer = new CivLayer()
    layer.observe(oneCiv([ship()], 0.5 * SPAN, 1000), 0)
    expect(layer.fx.flights.size).toBe(1)
    layer.observe(oneCiv([], 100, 1000), 1)
    expect(layer.fx.flights.size).toBe(0)
  })

  test('the clock never runs backwards between frames and stops with the frames', () => {
    const clock = new CivClock()
    clock.note(1000, 100, 0)
    clock.step(0.1)
    const ahead = clock.year
    expect(ahead).toBeGreaterThan(1000)
    clock.note(1005, 100, 0.12)
    clock.step(0.12)
    expect(clock.year).toBeGreaterThanOrEqual(ahead)
    clock.step(5)
    const frozen = clock.year
    clock.step(6)
    expect(clock.year).toBe(frozen)
    expect(clock.moving).toBe(false)
  })
})

describe('trade flow on the drawn routes', () => {
  const rowsFor = (pattern: number, a = 30, b = 2): FrameData =>
    frameOf(STARS, [civRow(1, pattern)], [light(100, 10, 1, a, [101]), light(101, 11, 1, b, [100])], [], 1e9, 1000)
  const dotsOf = (frame: FrameData, at = 0, layer = new CivLayer()): number[] => {
    layer.observe(frame, 0)
    return [...layer.scene(inputOf(frame, at))!.dots]
  }

  test('a link carries a transfer of the sim\'s own formula and shows more dots for more of it', () => {
    expect(transferOf(10, 1)).toBeCloseTo(2.5, 9)
    expect(transferOf(-10, 1)).toBeCloseTo(2.5, 9)
    expect(transferOf(10, 8)).toBeCloseTo(5, 9)
    expect(dotCountOf(0)).toBe(0)
    expect(dotCountOf(0.0005)).toBe(0)
    expect(dotCountOf(0.001)).toBe(1)
    expect(dotCountOf(0.004)).toBe(2)
    expect(dotCountOf(0.01)).toBe(3)
    expect(dotCountOf(0.03)).toBe(4)
    expect(dotCountOf(99)).toBe(FLOW_MAX_PER_ROUTE)
    expect(dotCountOf(0.01)).toBeGreaterThan(dotCountOf(0.002))
  })

  test('no trade between level lights, no dots; a gap draws them', () => {
    expect(dotsOf(rowsFor(-1, 10, 10)).length).toBe(0)
    expect(dotsOf(rowsFor(-1)).length / (4 * FLOW_DASH_PX)).toBe(dotCountOf(transferOf(28, 1)))
  })

  test('none in a dark age or a civil war, more in a trade boom', () => {
    expect(dotsOf(rowsFor(PATTERN.darkAge)).length).toBe(0)
    expect(dotsOf(rowsFor(PATTERN.civilWar)).length).toBe(0)
    expect(flowMulOf(PATTERN.tradeBoom, 0)).toBe(2)
    expect(flowMulOf(PATTERN.golden, 0)).toBe(1.5)
    expect(flowMulOf(PATTERN.tradeBoom, 1)).toBe(1)
    const calm = dotsOf(rowsFor(-1, 10.02, 10)).length
    const boom = dotsOf(rowsFor(PATTERN.tradeBoom, 10.02, 10)).length
    expect(boom).toBeGreaterThan(calm)
  })

  test('dots ride the route from the richer light to the poorer, and only where the route is drawn', () => {
    const frame = rowsFor(-1, 30, 2)
    const layer = new CivLayer()
    layer.observe(frame, 0)
    const scene = layer.scene(inputOf(frame, 0))!
    const camera = cameraAt(3)
    const xs = [camera.worldToScreenX(-20), camera.worldToScreenX(-14)]
    for (let o = 0; o < scene.dots.length; o += 4) {
      expect(scene.dots[o]).toBeGreaterThanOrEqual(Math.min(...xs) - 1)
      expect(scene.dots[o]).toBeLessThanOrEqual(Math.max(...xs) + 1)
    }
    const far = layer.scene({ ...inputOf(frame, 0), far: 1 })!
    expect(far.dots.length).toBe(0)
    expect(RULES.tradeFlow.shown({ far: 1, system: 0 })).toBe(false)
  })

  test('they move at a constant pixel speed while the clock runs and hold while it is paused', () => {
    const frame = rowsFor(-1, 30, 2)
    const layer = new CivLayer()
    layer.observe(frame, 0)
    const at = (t: number): number[] => [...layer.scene(inputOf(frame, t))!.dots]
    const a = at(0.0)
    const b = at(0.1)
    expect(b).not.toEqual(a)
    const dx = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1])
    expect(dx).toBeCloseTo(FLOW_SPEED_PX * 0.1, 0)
    const stopped = new CivLayer()
    const pausedFrame = frameOf(STARS, [civRow(1)], [light(100, 10, 1, 30, [101]), light(101, 11, 1, 2, [100])], [], 1e9, 0)
    stopped.observe(pausedFrame, 0)
    const p = [...stopped.scene(inputOf(pausedFrame, 0))!.dots]
    const q = [...stopped.scene(inputOf(pausedFrame, 3))!.dots]
    expect(q).toEqual(p)
    expect(p.length).toBeGreaterThan(0)
    const reduced = new CivLayer()
    reduced.observe(frame, 0)
    const r = [...reduced.scene(inputOf(frame, 0, true))!.dots]
    expect([...reduced.scene(inputOf(frame, 0.2, true))!.dots]).toEqual(r)
  })

  test('phases come from the two system ids alone', () => {
    expect(phaseOf(100, 101)).toBe(phaseOf(101, 100))
    expect(phaseOf(100, 101)).not.toBe(phaseOf(100, 102))
    for (let s = 0; s < 50; s++) {
      expect(phaseOf(s, s + 7)).toBeGreaterThanOrEqual(0)
      expect(phaseOf(s, s + 7)).toBeLessThan(1)
    }
    expect(dotPlace(0, 50, 0.25, 0)).toBeCloseTo(0.25, 9)
    expect(dotPlace(0, 50, 0.25, 1)).toBeCloseTo(0.75, 9)
    expect(dotPlace(0, 50, 0.25, 2)).toBeCloseTo(0.5, 9)
    expect(dotPlace(0, 50, 0.25, 3)).toBeCloseTo(0, 9)
    const one = dotsOf(rowsFor(-1))
    const two = dotsOf(rowsFor(-1))
    expect(two).toEqual(one)
  })

  test('the tradeFlow rule is never shown where routes are not', () => {
    for (let a = 0; a <= 40; a++) {
      for (let c = 0; c <= 40; c++) {
        const b = { far: a / 40, system: c / 40 }
        expect(RULES.tradeFlow.shown(b)).toBe(RULES.routes.shown(b))
      }
    }
  })

  test('the dots in one frame are capped, the largest transfers kept', () => {
    const stars: Star[] = []
    const lights: number[][] = []
    const COLS = 20
    for (let r = 0; r < 20; r++) {
      for (let c = 0; c < COLS; c++) {
        const k = r * COLS + c
        stars.push({ id: k + 1, sys: 1000 + k, x: (c - 10) * 4, y: (r - 10) * 4 })
        lights.push(light(1000 + k, k + 1, 1, (k * 7) % 31, c < COLS - 1 ? [1001 + k] : []))
      }
    }
    const frame = frameOf(stars, [civRow(1, PATTERN.tradeBoom)], lights, [], 1e9, 1000)
    const layer = new CivLayer()
    layer.observe(frame, 0)
    const scene = layer.scene({ ...inputOf(frame, 0), camera: cameraAt(1.5) })!
    let demand = 0
    for (let k = 0; k < stars.length; k++) {
      if (k % COLS < COLS - 1) {
        demand += dotCountOf(transferOf(((k * 7) % 31) - (((k + 1) * 7) % 31), 2))
      }
    }
    expect(layer.map.drawn.length).toBeGreaterThan(300)
    expect(demand).toBeGreaterThan(FLOW_MAX_DOTS)
    expect(scene.dots.length / (4 * FLOW_DASH_PX)).toBeLessThanOrEqual(FLOW_MAX_DOTS)
    expect(scene.dots.length / (4 * FLOW_DASH_PX)).toBeGreaterThan(FLOW_MAX_DOTS * 0.8)
  })
})
