import { describe, expect, test } from 'bun:test'
import { CivLayer, type CivSceneInput } from '../src/app/civLayer'
import { CivClock } from '../src/app/civClock'
import { evictLatest, flightProgress, isStreak, type Flight } from '../src/app/civFlight'
import { MAX_FLIGHTS, MAX_STREAKS, SHORT_FLIGHT_S, STREAK_LIFE_S } from '../src/app/civTraffic.constants'
import { CIV_LIGHT_COLUMNS, CIV_ROW_COLUMNS } from '../src/features/civs/frame'
import { Camera } from '../src/render/camera'
import { YEARS_PER_GAME_SECOND } from '../src/systems/star'
import { LAUNCH_LOG } from '../src/systems/civ/config'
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

function light(sys: number, host: number, civ: number, stock: number, links: number[] = [], share = 1, flows: number[] = [], since = 0): number[] {
  const l = [...links, -1, -1, -1, -1].slice(0, 4)
  const f = [...flows, 0, 0, 0, 0].slice(0, 4)
  const row = [sys, host, civ, share, stock, since, 0, ...l, -1, ...f]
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

  test('a launch plays once: a row that stays in the log across frames does not replay after its streak ends', () => {
    const layer = new CivLayer()
    const row = ship(40_000, 40_000 + 60)
    let year = 40_100
    const frameAt = (): FrameData => oneCiv([row], year++, 1e7)
    layer.observe(frameAt(), 0)
    expect(layer.fx.flights.size).toBe(1)
    for (let t = 0.1; t < STREAK_LIFE_S + 2; t += 0.1) {
      const frame = frameAt()
      layer.observe(frame, t)
      layer.scene(inputOf(frame, t))
    }
    expect(layer.fx.flights.size).toBe(0)
    for (let t = STREAK_LIFE_S + 2.1; t < STREAK_LIFE_S + 4; t += 0.1) {
      const frame = frameAt()
      layer.observe(frame, t)
      layer.scene(inputOf(frame, t))
      expect(layer.fx.flights.size).toBe(0)
    }
    layer.observe(oneCiv([], year++, 1e7), 9)
    layer.observe(oneCiv([row], year++, 1e7), 9.1)
    expect(layer.fx.flights.size).toBe(1)
  })

  test('two launches that differ only in their launch year are two flights, each once', () => {
    const layer = new CivLayer()
    const a = ship(1000, 1100)
    const b = ship(1050, 1100)
    layer.observe(oneCiv([a, b], 1200, 1e7), 0)
    expect(layer.fx.flights.size).toBe(2)
    layer.observe(oneCiv([a, b], 1210, 1e7), 0.05)
    expect(layer.fx.flights.size).toBe(2)
  })

  test('at most MAX_STREAKS streaks glide at once: a launch past them is never drawn, and the next ones are once they land', () => {
    const layer = new CivLayer()
    const many = Array.from({ length: MAX_STREAKS + 25 }, (_, k) => ship(1000 + k, 1100 + k))
    layer.observe(oneCiv(many, 1200, 1e7), 0)
    expect(layer.fx.flights.size).toBe(MAX_STREAKS)
    layer.observe(oneCiv(many, 1210, 1e7), 0.1)
    expect(layer.fx.flights.size).toBe(MAX_STREAKS)
    for (let t = 0.2; t < STREAK_LIFE_S + 0.5; t += 0.1) {
      const frame = oneCiv(many, 1220, 1e7)
      layer.observe(frame, t)
      layer.scene(inputOf(frame, t))
    }
    expect(layer.fx.flights.size).toBe(0)
    layer.observe(oneCiv([...many, ship(1300, 1400)], 1400, 1e7), STREAK_LIFE_S + 0.6)
    expect(layer.fx.flights.size).toBe(1)
  })

  test('a short launch first seen after the log window is not drawn at a fast clock, a long one under way is, mid-path', () => {
    const old = LAUNCH_LOG.windowYears + 1000
    const fast = new CivLayer()
    fast.observe(oneCiv([ship(10_000, 10_200)], 10_000 + old, 1e7), 0)
    expect(fast.fx.flights.size).toBe(0)
    const slow = new CivLayer()
    const frame = oneCiv([ship(0, SPAN)], 0.4 * SPAN, 1000)
    slow.observe(frame, 0)
    expect(slow.fx.flights.size).toBe(1)
    expect(placeOf(slow, frame, 0)).toBeCloseTo(0.4, 2)
  })

  test('paused, a new launch stands where the world clock puts it and nothing moves', () => {
    const layer = new CivLayer()
    const frame = oneCiv([ship(0, SPAN)], 0.25 * SPAN, 0)
    layer.observe(frame, 0)
    const at = placeOf(layer, frame, 0)
    expect(at).toBeCloseTo(0.25, 2)
    expect(placeOf(layer, frame, 5)).toBe(at)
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

  test('runs on evenly where the frames tell whole years, and never more than a year ahead', () => {
    const clock = new CivClock()
    const years: number[] = []
    for (let k = 0; k <= 120; k++) {
      const at = k / 60
      if (k % 3 === 0) {
        clock.note(Math.floor(1000 + at * 10), 10, at)
      }
      clock.step(at)
      years.push(clock.year)
      expect(clock.year).toBeGreaterThanOrEqual(Math.floor(1000 + at * 10))
      expect(clock.year).toBeLessThanOrEqual(1000 + at * 10 + 1.01)
    }
    const steps = years.slice(13).map((y, k) => y - years[k + 12])
    expect(Math.max(...steps)).toBeLessThan(0.4)
    expect(Math.min(...steps)).toBeGreaterThan(0.1)
  })
})
