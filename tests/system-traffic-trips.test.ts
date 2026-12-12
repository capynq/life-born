import { beforeEach, describe, expect, test } from 'bun:test'
import { ART_SCALE } from '../src/config'
import { Kind } from '../src/sim/bodies'
import { Camera, SYSTEM_FADE_TO_PX } from '../src/render/camera'
import { SceneRenderer } from '../src/render/scene'
import { drawSystemTraffic } from '../src/render/sceneTraffic'
import { tripMarks } from '../src/render/sceneTrips'
import { emptyScene, type CivScene } from '../src/render/territoryScene'
import { clearHandover, flowDrawn, handover, handoverDrawn, laneKey, rowDrawn } from '../src/render/trafficHandover'
import { LANE, lanesOf } from '../src/render/trafficLanes'
import { DEMOTE_S, PROMOTE_S, MIN_SPEED_PX } from '../src/render/sceneTraffic.constants'
import type { SystemCraft, TripCraft } from '../src/render/trafficTypes'
import { systemOfStar } from '../src/systems'
import { hohmannYears } from '../src/systems/hohmann'
import { TRIPS } from '../src/systems/civ/trips.constants'
import { TripBook, type TripRows } from '../src/app/tripBook'
import { TripClock } from '../src/app/tripClock'
import { tripTipOf, type TripNames } from '../src/app/tripTip'
import { trafficCardOf } from '../src/app/trafficCard'
import { TRIP_CARGO, TRIP_COL, TRIP_KIND, TRIP_OUTCOME, TRIP_PLACE } from '../src/worker/sysTripsTables'
import { STAGE } from '../src/systems/civ/config'

type Row = { id: number; civ?: number; kind: number; fromSlot: number; fromMoon?: number; toSlot: number; toSub?: number; departYear: number; arriveYear: number; cargo?: number; outcome?: number; outcomeYear?: number }

/* A stand-in for TripWatch's store: the rows of one table. */
function table(host: number, stamp: number, rows: Row[]): TripRows {
  const full = rows.map((r) => ({ civ: 4, fromMoon: -1, toSub: -1, cargo: TRIP_CARGO.ore, outcome: TRIP_OUTCOME.flying, outcomeYear: -1, ...r }))
  return { host, stamp, count: full.length, field: (row, column) => full[row][column as keyof (typeof full)[number]] as number }
}

const hop = (id: number, depart: number, arrive: number, extra: Partial<Row> = {}): Row => ({ id, kind: TRIP_KIND.hop, fromSlot: 1, toSlot: 2, departYear: depart, arriveYear: arrive, ...extra })

describe('the trip clock', () => {
  test('moves every frame on the rate, inside the frame year and the next, never backwards', () => {
    const c = new TripClock()
    expect(c.step(1000, 0.25, 0)).toBe(1000)
    let last = 1000
    for (let k = 1; k <= 30; k++) {
      const y = c.step(1000, 0.25, k * 0.1)
      expect(y).toBeGreaterThanOrEqual(last)
      expect(y).toBeLessThanOrEqual(1001)
      last = y
    }
    expect(last).toBeCloseTo(1000.75, 6)
    for (let k = 31; k <= 60; k++) {
      last = c.step(1000, 0.25, k * 0.1)
    }
    expect(last).toBe(1001)
  })

  test('closes a gap behind the frame year without a snap; jumps on a load or a big clock change', () => {
    const c = new TripClock()
    c.step(1000, 1, 0)
    const y1 = c.step(1001.5, 1, 0.1)
    expect(y1).toBeGreaterThan(1000.1)
    expect(y1).toBeLessThan(1001.5)
    let y = y1
    for (let k = 2; k < 40; k++) {
      y = c.step(1001.5, 1, k * 0.1)
    }
    expect(y).toBeGreaterThanOrEqual(1001.5)
    expect(c.step(900, 1, 4.1)).toBe(900)
    expect(c.step(5e6, 2.8e6, 4.2)).toBe(5e6)
  })

  test('paused it stands, and keeps its last pace', () => {
    const c = new TripClock()
    c.step(1000, 0.5, 0)
    const y = c.step(1000, 0.5, 0.2)
    expect(c.step(1000, 0, 0.4)).toBe(y)
    expect(c.step(1000, 0, 9)).toBe(y)
    expect(c.pace).toBe(0.5)
  })
})

describe('rows to craft', () => {
  test('each craft is at its true share of its trip; none before it leaves or after it lands; real launches are left to the legs', () => {
    const b = new TripBook()
    b.take(table(7, 1, [hop(11, 100, 102), hop(12, 101, 103), { id: 13, kind: TRIP_KIND.ship, fromSlot: 1, toSlot: TRIP_PLACE.edge, departYear: 0, arriveYear: 1e9, cargo: TRIP_CARGO.probe }]), 100.5)
    const at = (year: number) => new Map(b.craftAt(year, 0.2).map((t) => [t.id, t.u]))
    expect(at(100.5)).toEqual(new Map([[11, 0.25]]))
    const later = at(101.5)
    expect(later.get(11)).toBeCloseTo(0.75, 9)
    expect(later.get(12)).toBeCloseTo(0.25, 9)
    expect(at(102)).toEqual(new Map([[12, 0.5]]))
    expect(at(103.5).size).toBe(0)
    expect(b.sys).toBe(7)
  })

  test('the page keeps a trip after its row leaves the table, and forgets one that never left', () => {
    const b = new TripBook()
    b.take(table(7, 1, [hop(11, 100, 102), hop(12, 105, 107)]), 101)
    b.take(table(7, 2, []), 101)
    const ids = b.craftAt(101.5, 0.2).map((t) => t.id)
    expect(ids).toEqual([11])
    expect(b.craftAt(106, 0.2).length).toBe(0)
  })

  test('a recall reported late turns the craft back from where it is drawn, at its own speed', () => {
    const b = new TripBook()
    b.take(table(7, 1, [hop(11, 100, 104)]), 100)
    expect(b.craftAt(102, 0.2)[0].u).toBeCloseTo(0.5, 9)
    b.take(table(7, 2, [hop(11, 100, 104, { outcome: TRIP_OUTCOME.recalled, outcomeYear: 101 })]), 102)
    const t = b.craftAt(102, 0.2)[0]
    expect(t.u).toBeCloseTo(0.5, 9)
    expect(t.back).toBe(true)
    expect(b.craftAt(103, 0.2)[0].u).toBeCloseTo(0.25, 9)
    expect(b.craftAt(104.1, 0.2).length).toBe(0)
  })

  test('a recall known before it happens turns at its year; a loss flashes at its place, then is gone', () => {
    const b = new TripBook()
    b.take(table(7, 1, [hop(11, 100, 104, { outcome: TRIP_OUTCOME.recalled, outcomeYear: 103 }), hop(12, 100, 102, { outcome: TRIP_OUTCOME.lost, outcomeYear: 101 })]), 100.5)
    const byId = (year: number) => new Map(b.craftAt(year, 0.2).map((t) => [t.id, { u: t.u, back: t.back, flash: t.flash }]))
    expect(byId(101.5).get(11)).toEqual({ u: 0.375, back: false, flash: -1 })
    expect(byId(101.1).get(12)?.u).toBeCloseTo(0.5, 9)
    expect(byId(101.1).get(12)?.flash).toBeCloseTo(0.5, 6)
    const back = byId(103.5).get(11)
    expect(back?.u).toBeCloseTo(0.625, 9)
    expect(back?.back).toBe(true)
    expect(byId(101.3).has(12)).toBe(false)
  })

  test('the same rows at the same year give the same craft (determinism); paused they stand', () => {
    const rows = [hop(11, 100, 102), hop(12, 100.2, 101.4, { toSlot: TRIP_PLACE.ring, toSub: 3, kind: TRIP_KIND.shuttle })]
    const one = new TripBook()
    const two = new TripBook()
    one.take(table(7, 1, rows), 100.5)
    two.take(table(7, 1, rows), 100.5)
    const snap = (b: TripBook, y: number) => JSON.stringify(b.craftAt(y, 0.2))
    expect(snap(one, 100.7)).toBe(snap(two, 100.7))
    expect(snap(one, 100.7)).toBe(snap(one, 100.7))
  })

  test('a new watched system clears the old; a dropped watch keeps the craft in flight', () => {
    const b = new TripBook()
    b.take(table(7, 1, [hop(11, 100, 102)]), 100.5)
    b.take(table(-1, 2, []), 100.6)
    expect(b.craftAt(100.6, 0.2).length).toBe(1)
    b.take(table(9, 1, []), 100.7)
    expect(b.craftAt(100.7, 0.2).length).toBe(0)
  })

  test('the card counts the trips in flight when rows exist', () => {
    const b = new TripBook()
    b.take(table(7, 1, [hop(11, 100, 102), hop(12, 100, 101), { id: 13, kind: TRIP_KIND.builder, fromSlot: 1, toSlot: TRIP_PLACE.shell, departYear: 100, arriveYear: 100.6 }]), 100.5)
    expect(b.flyingAt(100.5)).toEqual([2, 0, 1, 0])
    const craft: SystemCraft = { sysId: 7, civ: 4, hue: 3, seat: 2, left: false, hops: 2, busy: 2, habitats: 0, ring: 0, builders: 0, builderHue: 3, builderSeat: -1, swarm: 0 }
    const planets = systemOfStar(5, 101).planets.slice(0, 3).map((p, k) => ({ ...p, index: k + 1 }))
    const view = trafficCardOf({ craft, seated: { stage: STAGE.starfaring, pattern: -1 }, planets, sysId: 7, ships: new Float64Array(0), year: 100.5, flying: b.flyingAt(100.5) })
    expect(view?.items[0]).toEqual({ glyph: 'hop', count: '2' })
    expect(view?.tip).toContain('In flight now, each a real trip: 2 hops, 1 builder')
  })
})

describe('the handover, lane by lane', () => {
  beforeEach(() => clearHandover())

  test('a lane goes to its rows at PROMOTE_S wall seconds a trip, back to the flow under DEMOTE_S, and never without live rows', () => {
    const key = laneKey(7, LANE.hop, 1, 2)
    expect(handover(key, 0.3, 0.25, true, 100, 0).real).toBe(false)
    expect(PROMOTE_S).toBe(1.5)
    clearHandover()
    expect(handover(key, 1.67, 1, true, 100, 0).real).toBe(true)
    expect(handover(laneKey(8, LANE.hop, 1, 2), 1.67, 1, false, 100, 0).real).toBe(false)
  })

  test('nothing appears or vanishes mid-lane: the flow finishes the trip it is on, rows are drawn from the cut', () => {
    const key = laneKey(7, LANE.hop, 1, 2)
    const flow = next(key, 1, 2, 100, 3.4)
    expect(flow.real).toBe(false)
    expect(flowDrawn(flow, 3.4 - 0.2, 0.2)).toBe(true)
    expect(rowDrawn(flow, 99)).toBe(false)
    const promoted = next(key, 1, 0.5, 101, 5.2)
    expect(promoted.real).toBe(true)
    expect(promoted.rowsFrom).toBe(101)
    expect(flowDrawn(promoted, 5.2 - 0.2, 0.2)).toBe(true)
    expect(flowDrawn(promoted, 5.9 - 0.2, 0.2)).toBe(true)
    expect(flowDrawn(promoted, 6.3 - 0.2, 0.2)).toBe(false)
    expect(rowDrawn(promoted, 100.9)).toBe(false)
    expect(rowDrawn(promoted, 101.2)).toBe(true)
    const back = next(key, 1, 1 / DEMOTE_S + 0.01, 102, 6)
    expect(back.real).toBe(false)
    expect(back.rowsTo).toBe(102)
    expect(rowDrawn(back, 101.5)).toBe(true)
    expect(rowDrawn(back, 100.5)).toBe(false)
    expect(rowDrawn(back, 102.5)).toBe(false)
    expect(flowDrawn(back, 6 - 0.2, 0.2)).toBe(false)
    expect(flowDrawn(back, 7.1 - 0.2, 0.2)).toBe(true)
  })

  test('between the lines the lane keeps its side', () => {
    const key = laneKey(7, LANE.builders, 3, -1)
    expect(next(key, 1, 1 / 1.6, 100, 0).real).toBe(true)
    expect(next(key, 1, 1 / 1.3, 100.5, 1).real).toBe(true)
    expect(next(key, 1, 1 / 1.1, 100.6, 1).real).toBe(false)
    expect(next(key, 1, 1 / 1.3, 100.7, 1).real).toBe(false)
  })
})

/* The lane's state on the next draw. */
function next(key: number, years: number, pace: number, year: number, phase: number) {
  handoverDrawn()
  return { ...handover(key, years, pace, true, year, phase) }
}

describe('hover text from a row', () => {
  const names: TripNames = { world: (slot) => `Velan ${'abcdefg'[slot]}`, moon: (slot, moon) => `Velan ${'abcdefg'[slot]} ${moon + 1}` }
  const trip = (r: Partial<TripCraft>): TripCraft => ({ id: 1, civ: 4, kind: TRIP_KIND.hop, fromSlot: 1, fromMoon: -1, toSlot: 2, toSub: -1, depart: 100, arrive: 100.35, cargo: TRIP_CARGO.ore, outcome: TRIP_OUTCOME.flying, u: 0, back: false, flash: -1, ...r })

  test('kind, ends by name, cargo and when it arrives, in true terms', () => {
    expect(tripTipOf(trip({}), names, 100)).toBe('Hop · Velan b to Velan c · ore · arrives in 4 months')
    expect(tripTipOf(trip({ toSlot: 1, toSub: 0, arrive: 100.011, cargo: TRIP_CARGO.people }), names, 100)).toBe('Moon hop · Velan b to Velan b 1 · people · arrives in 4 days')
    expect(tripTipOf(trip({ kind: TRIP_KIND.shuttle, toSlot: TRIP_PLACE.ring, toSub: 6, arrive: 100.0014, cargo: TRIP_CARGO.people }), names, 100)).toBe('Shuttle · Velan b to habitat 7 · people · arrives in 12 hours')
    expect(tripTipOf(trip({ kind: TRIP_KIND.builder, toSlot: TRIP_PLACE.shell, arrive: 102.6, cargo: TRIP_CARGO.collectors }), names, 100)).toBe('Builder · Velan b to the swarm · collectors · arrives in 2.6 years')
    expect(tripTipOf(trip({ fromSlot: TRIP_PLACE.ring, fromMoon: 2, toSlot: 1, kind: TRIP_KIND.shuttle }), names, 100.2)).toBe('Shuttle · habitat 3 to Velan b · ore · arrives in 55 days')
  })

  test('arrived, recalled and lost say so', () => {
    expect(tripTipOf(trip({ outcome: TRIP_OUTCOME.arrived }), names, 100.4)).toBe('Hop · Velan b to Velan c · ore · arrived')
    expect(tripTipOf(trip({}), names, 100.4)).toBe('Hop · Velan b to Velan c · ore · arrived')
    expect(tripTipOf(trip({ outcome: TRIP_OUTCOME.recalled }), names, 100.1)).toBe('Hop · Velan b to Velan c · ore · recalled, flying home')
    expect(tripTipOf(trip({ outcome: TRIP_OUTCOME.lost }), names, 100.1)).toBe('Hop · Velan b to Velan c · ore · lost')
  })
})

const W = 360
const H = 240
const view = { count: 1, kind: new Uint8Array([Kind.Star]), x: new Float64Array([0]), y: new Float64Array([0]), radius: new Float64Array([0.4]), mass: new Float64Array([12]), id: new Float64Array([101]), flags: new Uint8Array([0]), sysId: new Float64Array([101]) }

function render(civ: CivScene): SceneRenderer {
  const scene = new SceneRenderer(W, H, 5)
  scene.cloudLevel = 'off'
  const camera = new Camera()
  camera.setView(W, H)
  camera.zoom = (SYSTEM_FADE_TO_PX * 5) / ART_SCALE
  scene.draw(view, camera, { epoch: 'cosmos', time: 100, realTime: 3, systemTime: 3, showDarkMatter: false, civ })
  return scene
}

function tripScene(trips: TripCraft[], year: number, pace = 0.25): CivScene {
  const civ = emptyScene()
  civ.craftAlpha = 1
  civ.trips = trips
  civ.tripSys = 101
  civ.tripLive = true
  civ.tripYear = year
  civ.tripPace = pace
  return civ
}

describe('drawing the rows', () => {
  beforeEach(() => clearHandover())
  const planets = systemOfStar(5, 101).planets
  const p = planets[0].index
  const q = planets[planets.length - 1].index
  const row = (id: number, u: number, r: Partial<TripCraft> = {}): TripCraft => ({ id, civ: 4, kind: TRIP_KIND.hop, fromSlot: p, fromMoon: -1, toSlot: q, toSub: -1, depart: 101, arrive: 105, cargo: TRIP_CARGO.ore, outcome: TRIP_OUTCOME.flying, u, back: false, flash: -1, ...r })

  test('a row is drawn at its share of the trip between its two worlds, and the hover finds it there', () => {
    expect(planets.length).toBeGreaterThan(1)
    const scene = render(tripScene([row(11, 0.25), row(12, 0.75)], 101))
    expect(scene.craftDots).toBeGreaterThan(4)
    const marks = tripMarks()
    expect(marks.map((m) => m.trip.id)).toEqual([11, 12])
    const cx = W / 2
    const cy = H / 2
    const r0 = Math.hypot(marks[0].x - cx, marks[0].y - cy)
    const r1 = Math.hypot(marks[1].x - cx, marks[1].y - cy)
    expect(r1).toBeGreaterThan(r0)
  })

  test('the same rows at the same year draw the same bytes; a short lane at a fast clock is not drawn from rows', () => {
    const a = render(tripScene([row(11, 0.4)], 101))
    clearHandover()
    const b = render(tripScene([row(11, 0.4)], 101))
    expect(Buffer.from(b.fb.pixels.buffer).equals(Buffer.from(a.fb.pixels.buffer))).toBe(true)
    clearHandover()
    expect(render(tripScene([row(11, 0.4)], 101, 1000)).craftDots).toBe(0)
  })

  test('a recalled craft heads home; a loss is a small flash', () => {
    const out = render(tripScene([row(11, 0.5)], 101))
    clearHandover()
    const home = render(tripScene([row(11, 0.5, { back: true, outcome: TRIP_OUTCOME.recalled })], 101))
    expect(home.craftDots).toBe(out.craftDots)
    expect(Buffer.from(home.fb.pixels.buffer).equals(Buffer.from(out.fb.pixels.buffer))).toBe(false)
    clearHandover()
    const lost = render(tripScene([row(11, 0.5, { flash: 0.1, outcome: TRIP_OUTCOME.lost })], 101))
    expect(lost.craftDots).toBeGreaterThanOrEqual(1)
    expect(lost.craftDots).toBeLessThanOrEqual(5)
  })

  test('through the draw: on a lane with flow and rows the flow finishes its trips and only rows leaving after the cut are drawn; back again, the rows finish and the flow restarts at its world', () => {
    const craft: SystemCraft = { sysId: 101, civ: 4, hue: 3, seat: p, left: false, hops: 1, busy: 1, habitats: 0, ring: 0, builders: 0, builderHue: 3, builderSeat: -1, swarm: 0 }
    const far = lanesOf(craft, planets, 1, Infinity).find((l) => l.kind === LANE.hop)?.to?.index ?? q
    const rows = [row(21, 0.5, { toSlot: far, depart: 99, arrive: 103 }), row(22, 0.5, { toSlot: far, depart: 101.5, arrive: 105.5 })]
    const scene = (pace: number, flow: number, year: number, trips: TripCraft[]): CivScene => {
      const civ = tripScene(trips, year, pace)
      civ.craft = new Map([[101, craft]])
      civ.swarmSpin = flow
      return civ
    }
    const fast = render(scene(1000, 10, 101, rows))
    expect(fast.craftDots).toBeGreaterThan(0)
    expect(tripMarks().length).toBe(0)
    const flowOnly = (pace: number, flow: number, year: number) => render(scene(pace, flow, year, [])).craftDots
    const atCut = flowOnly(1e-4, 10.2, 101)
    expect(atCut).toBeGreaterThan(0)
    render(scene(1e-4, 10.3, 101.6, rows))
    expect(tripMarks().map((m) => m.trip.id)).toEqual([22])
    let flow = 10.3
    let dots = atCut
    for (let k = 0; k < 400 && dots > 0; k++) {
      flow += 0.4
      dots = flowOnly(1e-4, flow, 101.6)
    }
    expect(dots).toBe(0)
    render(scene(1000, flow + 0.1, 102, rows))
    expect(tripMarks().map((m) => m.trip.id)).toEqual([22])
    render(scene(1000, flow + 0.2, 102, [row(22, 0.55, { toSlot: far, depart: 101.5, arrive: 105.5 })]))
    expect(tripMarks().map((m) => m.trip.id)).toEqual([22])
    expect(flowOnly(1000, flow + 0.3, 102)).toBeLessThanOrEqual(2)
    let back = 0
    for (let k = 0; k < 400 && back === 0; k++) {
      back = flowOnly(1000, flow + 0.4 + k * 0.4, 102)
    }
    expect(back).toBeGreaterThan(0)
  })

  test('a seat world whose record has ended has no real hops or shuttles either; its builders fly', () => {
    const left: SystemCraft = { sysId: 101, civ: 4, hue: 3, seat: p, left: true, hops: 0, busy: 0, habitats: 0, ring: 0, builders: 0, builderHue: 3, builderSeat: -1, swarm: 0 }
    const civ = tripScene([row(31, 0.4), row(32, 0.4, { kind: TRIP_KIND.builder, toSlot: TRIP_PLACE.shell })], 101)
    civ.craft = new Map([[101, left]])
    render(civ)
    expect(tripMarks().map((m) => m.trip.id)).toEqual([32])
  })

  test('paused, the craft stand: the same year draws the same craft at the same places', () => {
    const a = render(tripScene([row(11, 0.3), row(12, 0.6)], 101))
    const first = tripMarks().map((m) => [m.trip.id, m.x, m.y])
    const b = render(tripScene([row(11, 0.3), row(12, 0.6)], 101))
    expect(tripMarks().map((m) => [m.trip.id, m.x, m.y])).toEqual(first)
    expect(Buffer.from(b.fb.pixels.buffer).equals(Buffer.from(a.fb.pixels.buffer))).toBe(true)
  })

  test('budget: a full table (192 rows) draws in well under a millisecond', () => {
    const trips = Array.from({ length: 192 }, (_, k) => row(k, (k + 0.5) / 192, { fromSlot: planets[k % planets.length].index, toSlot: planets[(k + 1) % planets.length].index }))
    const civ = tripScene(trips, 101)
    const scene = render(civ)
    const roster = (scene as unknown as { roster: Parameters<typeof drawSystemTraffic>[1] }).roster
    const camera = new Camera()
    camera.setView(W, H)
    camera.zoom = (SYSTEM_FADE_TO_PX * 5) / ART_SCALE
    const ms: number[] = []
    for (let k = 0; k < 300; k++) {
      const t0 = performance.now()
      drawSystemTraffic(scene.fb, roster, camera, { epoch: 'cosmos', time: 100, realTime: 3, systemTime: 3, showDarkMatter: false, civ }, 1)
      ms.push(performance.now() - t0)
    }
    ms.sort((x, y) => x - y)
    console.log(`system trips draw (192 rows): median ${ms[150].toFixed(4)} ms, p95 ${ms[285].toFixed(4)} ms`)
    expect(ms[150]).toBeLessThan(0.5)
  })
})

describe('density: the flow against the table', () => {
  test('craft at once on a hop lane agree in order of magnitude at the handover', () => {
    const planets = [0.12, 0.3, 0.55, 1.1, 2.2].map((x, k) => ({ ...systemOfStar(5, 101).planets[0], index: k, x, moons: [] }))
    const craft: SystemCraft = { sysId: 101, civ: 4, hue: 3, seat: planets[0].index, left: false, hops: 2, busy: 2, habitats: 0, ring: 0, builders: 0, builderHue: 3, builderSeat: -1, swarm: 0 }
    const lanes = lanesOf(craft, planets, 1, Infinity).filter((l) => l.kind === LANE.hop)
    const lines: string[] = []
    for (const l of lanes) {
      const years = hohmannYears(l.from.x, l.to?.x ?? l.from.x, 1)
      const busy = TRIPS.busyByStage[STAGE.starfaring]
      const tablePerYear = busy / Math.max(years, TRIPS.sampleYears)
      const tableAtOnce = tablePerYear * years
      const pace = years / PROMOTE_S
      const lanePx = 100
      const flowPerYear = (l.count * Math.max(MIN_SPEED_PX, l.speedPx)) / ART_SCALE / (lanePx / ART_SCALE) / pace
      lines.push(`hop ${years.toFixed(2)} yr at ${pace.toFixed(2)} yr/s: flow ${l.count} at once, ${flowPerYear.toFixed(2)} trips/yr; table ${tableAtOnce.toFixed(2)} at once, ${tablePerYear.toFixed(2)} trips/yr`)
      if (years >= PROMOTE_S * 0.25) {
        expect(l.count / tableAtOnce).toBeLessThan(10)
        expect(l.count / tableAtOnce).toBeGreaterThan(0.1)
      }
    }
    console.log(lines.join('\n'))
    expect(TRIP_COL.id).toBe(0)
  })
})
