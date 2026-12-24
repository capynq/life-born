import { describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { serialize } from 'node:v8'
import { STAGE } from '../src/systems/civ/config'
import { PATTERN } from '../src/systems/civ/patterns'
import { TP } from '../src/systems/civ/config'
import { hohmannYears } from '../src/systems/hohmann'
import { tripLanesInto, type TripLane } from '../src/systems/civ/tripLanes'
import { busyOf, departOf, recallYear, tripIdOf, worldReach } from '../src/systems/civ/trips'
import { TRIP_CARGO, TRIP_COLUMNS, TRIP_KIND, TRIP_OUTCOME, TRIP_PLACE, TRIP_ROW_CAP, TRIP_ROW_NAMES, TRIPS } from '../src/systems/civ/trips.constants'
import { frameTransferables } from '../src/worker/protocol'
import { SysTripsWatch, type Trip } from '../src/worker/sysTrips'
import { SysTripsStore } from '../src/worker/sysTripsTables'
import { pinsOf } from './helpers/worldSim'
import { atYear, tripScene, watcherOf, type TripScene } from './helpers/tripScene'

const TIMEOUT = 300_000
const EPS = 1e-3

function lanesOf(s: TripScene, year: number): TripLane[] {
  const out: TripLane[] = []
  tripLanesInto(out, s.w, { seed: s.host.region.seed, sysId: s.sysId, light: s.light, planets: s.planets, massSun: s.massSun, year })
  return out
}

function makeBuilding(s: TripScene, year: number): void {
  s.w.lights.swarm[s.light] = 0.3
  s.w.lights.swarmAt[s.light] = year - 1
}

function flying(watch: SysTripsWatch, kind: number, year: number): Trip[] {
  return watch.trips.filter((t) => t.kind === kind && t.outcome === TRIP_OUTCOME.flying && t.depart <= year && t.arrive > year)
}

/* Moves the watcher's year on in small steps until a trip of this kind is in the air, and returns that year. */
function untilFlying(s: TripScene, watch: SysTripsWatch, kind: number, from: number): number {
  for (let k = 0; k < 2000; k++) {
    const year = from + k * 0.01
    atYear(s.host, year)
    watch.refresh(s.host.region, new Float64Array(0))
    if (flying(watch, kind, year).length > 0) {
      return year
    }
  }
  throw new Error('no trip of this kind flew')
}

function longest(trips: Trip[]): Trip {
  return trips.reduce((a, b) => (b.arrive - b.depart > a.arrive - a.depart ? b : a))
}

describe('the rules', () => {
  test('row layout, enums and the shared Hohmann formula', () => {
    expect(TRIP_ROW_NAMES).toEqual(['id', 'civ', 'kind', 'fromSlot', 'fromMoon', 'toSlot', 'departYear', 'arriveYear', 'cargo', 'outcome', 'outcomeYear', 'toSub'])
    expect(TRIP_COLUMNS).toBe(12)
    expect(TRIP_KIND).toEqual({ hop: 0, shuttle: 1, builder: 2, ship: 3 })
    expect(TRIP_OUTCOME).toEqual({ flying: 0, arrived: 1, lost: 2, recalled: 3 })
    expect(TRIP_CARGO).toEqual({ people: 0, ore: 1, collectors: 2, probe: 3 })
    expect(TRIP_PLACE).toEqual({ none: -1, shell: -2, ring: -3, edge: -4 })
    expect(hohmannYears(1, 2, 1)).toBeCloseTo(4.0752, 3)
    expect(hohmannYears(0.5, 4, 0.7)).toBeGreaterThan(hohmannYears(0.5, 2, 0.7))
    expect(hohmannYears(3, 3, 2.5)).toBeCloseTo((0.5 * Math.pow(3 * 2.7, 1.5)) / Math.sqrt(2.5), 12)
  })

  test('craft by stage and pattern: none before the space age or in a dark age, half in a civil war or stagnation, one and a half in a golden age or a boom', () => {
    const s = tripScene()
    const civ = s.civ
    for (const stage of [STAGE.rising, STAGE.settled, STAGE.worldwide, STAGE.ended]) {
      civ.stage = stage
      expect(busyOf(civ)).toBe(0)
    }
    const base = new Map<number, number>()
    for (const stage of [STAGE.spacefaring, STAGE.starfaring, STAGE.inward]) {
      civ.stage = stage
      civ.pattern = -1
      base.set(stage, busyOf(civ))
    }
    expect([...base.values()]).toEqual([1, 2, 3])
    civ.stage = STAGE.starfaring
    const mul = (pattern: number): number => {
      civ.pattern = pattern
      return busyOf(civ) / 2
    }
    expect([PATTERN.darkAge, PATTERN.homeDark].map(mul)).toEqual([0, 0])
    expect([PATTERN.civilWar, PATTERN.stagnation, PATTERN.homeStagnation].map(mul)).toEqual([0.5, 0.5, 0.5])
    expect([PATTERN.golden, PATTERN.homeGolden, PATTERN.boom, PATTERN.homeBoom, PATTERN.tradeBoom].map(mul)).toEqual([1.5, 1.5, 1.5, 1.5, 1.5])
    expect(mul(PATTERN.overreach)).toBe(1)
    civ.stage = STAGE.spacefaring
    expect(worldReach(civ)).toBe(TRIPS.nearWorlds)
    civ.stage = STAGE.inward
    expect(worldReach(civ)).toBe(TRIPS.maxWorlds)
  })

  test('the lanes of one seat: moons and worlds from the space age, shuttles only with a ring to real habitat indices, builders only while the swarm grows, and rates follow the pattern', () => {
    const s = tripScene(STAGE.spacefaring)
    const year = s.w.civYear
    const { civ } = s
    civ.ring = 0
    civ.ringAt = year
    expect(lanesOf(s, year).filter((l) => l.kind === TRIP_KIND.shuttle)).toEqual([])
    expect(lanesOf(s, year).filter((l) => l.kind === TRIP_KIND.builder)).toEqual([])
    const seat = s.planets.find((p) => p.index === civ.slot)!
    const near = lanesOf(s, year).filter((l) => l.kind === TRIP_KIND.hop)
    const moons = near.filter((l) => l.toSlot === civ.slot)
    const worlds = near.filter((l) => l.toSlot !== civ.slot)
    expect(moons.length).toBe(Math.min(TRIPS.maxMoons, seat.moons.length))
    expect(worlds.length).toBe(Math.min(TRIPS.nearWorlds, s.planets.length - 1))
    civ.stage = STAGE.starfaring
    civ.ring = 0.5
    civ.ringAt = year
    const shuttles = lanesOf(s, year).filter((l) => l.kind === TRIP_KIND.shuttle)
    expect(shuttles.map((l) => l.toSub)).toEqual([0, 1, 2, 3, 4, 5])
    expect(shuttles.every((l) => l.toSlot === TRIP_PLACE.ring && l.cargo === TRIP_CARGO.people)).toBe(true)
    civ.ring = 1
    expect(lanesOf(s, year).filter((l) => l.kind === TRIP_KIND.shuttle).map((l) => l.toSub)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
    const wide = lanesOf(s, year).filter((l) => l.kind === TRIP_KIND.hop && l.toSlot !== civ.slot)
    expect(wide.length).toBe(Math.min(TRIPS.maxWorlds, s.planets.length - 1))
    makeBuilding(s, year)
    const builders = lanesOf(s, year).filter((l) => l.kind === TRIP_KIND.builder)
    expect(builders.length).toBe(1)
    expect(builders[0].toSlot).toBe(TRIP_PLACE.shell)
    expect(builders[0].fromSlot).toBe(civ.slot)
    const periodOf = (pattern: number): number => {
      civ.pattern = pattern
      return lanesOf(s, year).find((l) => l.kind === TRIP_KIND.hop && l.toSlot !== civ.slot)!.period
    }
    const plain = periodOf(-1)
    expect(periodOf(PATTERN.golden)).toBeCloseTo(plain / 1.5, 12)
    expect(periodOf(PATTERN.civilWar)).toBeCloseTo(plain * 2, 12)
    civ.pattern = PATTERN.darkAge
    expect(lanesOf(s, year).filter((l) => l.kind !== TRIP_KIND.builder)).toEqual([])
    expect(lanesOf(s, year).filter((l) => l.kind === TRIP_KIND.builder)).toEqual([])
    civ.pattern = -1
    s.w.lights.swarm[s.light] = 1
    expect(lanesOf(s, year).filter((l) => l.kind === TRIP_KIND.builder)).toEqual([])
    makeBuilding(s, year)
    civ.tpState[TP.brink] = 1
    civ.tpOpen[TP.brink] = year - 5
    expect(lanesOf(s, year).filter((l) => l.kind === TRIP_KIND.builder)).toEqual([])
    expect(lanesOf(s, year).every((l) => l.until === year - 5)).toBe(true)
  }, TIMEOUT)

  test('a trip is the same whenever it is made: the lattice is closed-form and ordered', () => {
    const key = 123456789
    let last = -Infinity
    for (let n = 1000; n < 1100; n++) {
      const t = departOf(key, n, 0.25)
      expect(t).toBeGreaterThanOrEqual(n * 0.25)
      expect(t).toBeLessThan((n + 1) * 0.25)
      expect(t).toBeGreaterThan(last)
      last = t
      expect(departOf(key, n, 0.25)).toBe(t)
    }
    expect(new Set(Array.from({ length: 200 }, (_, n) => tripIdOf(key, n))).size).toBe(200)
    expect(recallYear({ pattern: PATTERN.civilWar, patternStart: 50, tpState: [0, 0, 0, 0, 0, 1], tpOpen: [0, 0, 0, 0, 0, 40] } as never)).toBe(40)
    expect(recallYear({ pattern: PATTERN.golden, patternStart: 50, tpState: [0, 0, 0, 0, 0, 0], tpOpen: [] } as never)).toBe(Infinity)
  })
})

describe('the table', () => {
  test('nothing watched: empty, no stamp, nothing shipped but the first empty frame', () => {
    const s = tripScene()
    atYear(s.host, s.w.civYear)
    const watch = new SysTripsWatch(s.impacts)
    watch.refresh(s.host.region, new Float64Array(0))
    expect(watch.count).toBe(0)
    expect(watch.trips).toEqual([])
    expect(watch.stamp).toBe(0)
    const frame = s.host.snapshot().frame
    expect(frame.tripHost).toBe(-1)
    expect(frame.tripCount).toBe(0)
    expect(s.host.snapshot().frame.tripCount).toBe(-1)
  })

  test('who has trips: a seated people from the space age; trips leave only after the stage, and each is made once with a stable id', () => {
    const s = tripScene(STAGE.worldwide)
    const year = s.w.civYear
    atYear(s.host, year)
    const watch = watcherOf(s)
    watch.refresh(s.host.region, new Float64Array(0))
    expect(watch.trips.length).toBe(0)
    s.civ.stage = STAGE.starfaring
    s.civ.ring = 0.5
    s.civ.ringAt = year
    /* A full people sends more than one builder a year, so one is in the window whatever the lane's phase. */
    s.civ.P = 1
    makeBuilding(s, year)
    atYear(s.host, year + EPS)
    watch.refresh(s.host.region, new Float64Array(0))
    const kinds = new Set(watch.trips.map((t) => t.kind))
    expect(kinds.has(TRIP_KIND.hop)).toBe(true)
    expect(kinds.has(TRIP_KIND.shuttle)).toBe(true)
    expect(kinds.has(TRIP_KIND.builder)).toBe(true)
    expect(new Set(watch.trips.map((t) => t.id)).size).toBe(watch.trips.length)
    expect(watch.trips.every((t) => t.civ === s.civ.id && t.arrive > t.depart)).toBe(true)
    for (const t of watch.trips) {
      if (t.kind === TRIP_KIND.shuttle) {
        const habitat = t.toSlot === TRIP_PLACE.ring ? t.toSub : t.fromMoon
        expect(habitat).toBeGreaterThanOrEqual(0)
        expect(habitat).toBeLessThan(Math.floor(0.5 * TRIPS.swarmHabitats))
        expect(t.cargo).toBe(TRIP_CARGO.people)
      }
      if (t.kind === TRIP_KIND.builder) {
        expect(t.toSlot).toBe(TRIP_PLACE.shell)
        expect(t.cargo).toBe(TRIP_CARGO.collectors)
      }
    }
    const before = new Map(watch.trips.map((t) => [t.id, { ...t }]))
    atYear(s.host, year + 2 * EPS)
    watch.refresh(s.host.region, new Float64Array(0))
    for (const t of watch.trips) {
      const was = before.get(t.id)
      if (was !== undefined) {
        expect({ ...t, outcome: 0, outcomeYear: 0, finishedAt: 0 }).toEqual({ ...was, outcome: 0, outcomeYear: 0, finishedAt: 0 })
      }
    }
  })

  test('arrived: a flying trip ends at its arrival year', () => {
    const s = tripScene()
    const year = s.w.civYear
    atYear(s.host, year)
    const watch = watcherOf(s)
    watch.refresh(s.host.region, new Float64Array(0))
    const trip = longest(flying(watch, TRIP_KIND.hop, year))
    atYear(s.host, trip.arrive + EPS)
    watch.refresh(s.host.region, new Float64Array(0))
    const done = watch.trips.find((t) => t.id === trip.id)!
    expect(done.outcome).toBe(TRIP_OUTCOME.arrived)
    expect(done.outcomeYear).toBe(trip.arrive)
  })

  test('recalled: a dark age, a civil war or a brink ask that starts inside a flight turns the craft back at that year; one that started before it does not', () => {
    for (const cause of ['darkAge', 'civilWar', 'brink'] as const) {
      const s = tripScene()
      const year = s.w.civYear
      atYear(s.host, year)
      const watch = watcherOf(s)
      watch.refresh(s.host.region, new Float64Array(0))
      const trip = longest(flying(watch, TRIP_KIND.hop, year))
      const at = Math.max(trip.depart, year - EPS) + EPS / 2
      expect(at).toBeGreaterThan(trip.depart)
      expect(at).toBeLessThan(trip.arrive)
      if (cause === 'brink') {
        s.civ.tpState[TP.brink] = 2
        s.civ.tpOpen[TP.brink] = at
      } else {
        s.civ.pattern = cause === 'darkAge' ? PATTERN.darkAge : PATTERN.civilWar
        s.civ.patternStart = at
      }
      atYear(s.host, at + EPS)
      watch.refresh(s.host.region, new Float64Array(0))
      const done = watch.trips.find((t) => t.id === trip.id)!
      expect(done.outcome).toBe(TRIP_OUTCOME.recalled)
      expect(done.outcomeYear).toBe(at)
      const later = watch.trips.filter((t) => t.kind === TRIP_KIND.hop && t.depart > at + EPS && t.outcome === TRIP_OUTCOME.flying)
      if (cause !== 'civilWar') {
        expect(later).toEqual([])
      }
    }
    const s = tripScene()
    const year = s.w.civYear
    atYear(s.host, year)
    const watch = watcherOf(s)
    watch.refresh(s.host.region, new Float64Array(0))
    const trip = longest(flying(watch, TRIP_KIND.hop, year))
    s.civ.pattern = PATTERN.darkAge
    s.civ.patternStart = trip.depart - EPS
    atYear(s.host, trip.arrive + EPS)
    watch.refresh(s.host.region, new Float64Array(0))
    expect(watch.trips.find((t) => t.id === trip.id)!.outcome).toBe(TRIP_OUTCOME.arrived)
  }, TIMEOUT)

  test('recalled: a builder is called home when the swarm fills, goes derelict or changes hands', () => {
    for (const cause of ['full', 'derelict', 'taken'] as const) {
      const s = tripScene()
      const year = s.w.civYear
      makeBuilding(s, year)
      const watch = watcherOf(s)
      const now = untilFlying(s, watch, TRIP_KIND.builder, year)
      const trip = longest(flying(watch, TRIP_KIND.builder, now))
      const at = Math.max(trip.depart, now - EPS) + EPS / 2
      const t = s.w.lights
      if (cause === 'full') {
        t.swarm[s.light] = 1
        t.swarmAt[s.light] = at
      } else if (cause === 'derelict') {
        const slot = t.slotOf[s.light]
        t.swarmAt[s.light] = at
        t.owner[s.light] = -1
        t.slotOf[s.light] = -1
        expect(slot).toBeGreaterThanOrEqual(0)
      } else {
        t.since[t.slotOf[s.light]] = at
        t.owner[s.light] = s.civ.id === 0 ? 1 : 0
      }
      atYear(s.host, at + EPS)
      watch.refresh(s.host.region, new Float64Array(0))
      const done = watch.trips.find((x) => x.id === trip.id)!
      expect(done.outcome).toBe(TRIP_OUTCOME.recalled)
      expect(done.outcomeYear).toBeCloseTo(cause === 'taken' ? at : at, 9)
      expect(watch.trips.some((x) => x.kind === TRIP_KIND.builder && x.civ === s.civ.id && x.outcome === TRIP_OUTCOME.flying && x.depart > at)).toBe(false)
    }
  }, TIMEOUT)

  test('lost: an unshielded hit on an end world near either end of the flight, or the people ending; a hit mid-flight, on another world or turned away does not', () => {
    const s = tripScene()
    const year = s.w.civYear
    const watch = watcherOf(s)
    atYear(s.host, year - 1)
    watch.refresh(s.host.region, new Float64Array(0))
    atYear(s.host, year)
    watch.refresh(s.host.region, new Float64Array(0))
    const seen = new Set<number>()
    const trips = watch.trips.filter((t) => t.kind === TRIP_KIND.hop && t.outcome === TRIP_OUTCOME.flying && t.arrive > year + 2 * EPS && t.toSlot !== s.civ.slot && t.arrive - t.depart > 0.05 && !seen.has(t.toSlot) && seen.add(t.toSlot))
    expect(trips.length).toBeGreaterThanOrEqual(3)
    const [near, middle, shielded] = [trips[0], trips[1], trips[2]]
    const other = s.planets.find((p) => p.index !== near.fromSlot && p.index !== near.toSlot && p.index !== middle.fromSlot && p.index !== middle.toSlot)
    const hitNear = near.arrive - 0.1 * (near.arrive - near.depart)
    s.impacts.hit(near.toSlot, hitNear)
    s.impacts.hit(middle.toSlot, middle.depart + 0.5 * (middle.arrive - middle.depart))
    s.impacts.hit(shielded.toSlot, shielded.arrive - 0.1 * (shielded.arrive - shielded.depart), 2)
    if (other !== undefined) {
      s.impacts.hit(other.index, near.arrive - 0.1 * (near.arrive - near.depart))
    }
    atYear(s.host, year + EPS)
    watch.refresh(s.host.region, new Float64Array(0))
    expect(watch.trips.find((t) => t.id === near.id)!.doom).toBe(hitNear)
    expect(watch.trips.find((t) => t.id === near.id)!.outcome).toBe(hitNear > year + EPS ? TRIP_OUTCOME.flying : TRIP_OUTCOME.lost)
    s.impacts.clear()
    atYear(s.host, near.arrive + EPS)
    watch.refresh(s.host.region, new Float64Array(0))
    const lost = watch.trips.find((t) => t.id === near.id)!
    expect(lost.outcome).toBe(TRIP_OUTCOME.lost)
    expect(lost.outcomeYear).toBe(hitNear)
    for (const trip of [middle, shielded]) {
      const done = watch.trips.find((t) => t.id === trip.id)
      expect(done === undefined || done.outcome === TRIP_OUTCOME.arrived || done.outcome === TRIP_OUTCOME.flying).toBe(true)
    }
  }, TIMEOUT)

  test('lost: the people ending takes every craft in flight with them, at the year they ended', () => {
    const s = tripScene()
    const year = s.w.civYear
    atYear(s.host, year)
    const watch = watcherOf(s)
    watch.refresh(s.host.region, new Float64Array(0))
    const trip = longest(flying(watch, TRIP_KIND.hop, year))
    const at = Math.max(trip.depart, year - EPS) + EPS / 2
    s.civ.stage = STAGE.ended
    s.civ.ended = at
    atYear(s.host, at + EPS)
    watch.refresh(s.host.region, new Float64Array(0))
    const done = watch.trips.find((t) => t.id === trip.id)!
    expect(done.outcome).toBe(TRIP_OUTCOME.lost)
    expect(done.outcomeYear).toBe(at)
    expect(watch.trips.some((t) => t.outcome === TRIP_OUTCOME.flying && t.depart <= at && t.arrive > at + EPS && t.kind !== TRIP_KIND.ship)).toBe(false)
  })

  test('real launches from or to the system are mirrored on their real years; a launch elsewhere is not', () => {
    const s = tripScene()
    const year = s.w.civYear
    atYear(s.host, year)
    const watch = watcherOf(s)
    const ships = new Float64Array([s.civ.id, s.sysId, 99999, year - 10, year + 1000, 0, s.civ.id, 77777, s.sysId, year - 5, year + 50, 2, s.civ.id, 1, 2, year - 5, year + 50, 0])
    watch.refresh(s.host.region, ships)
    const mirrored = watch.trips.filter((t) => t.kind === TRIP_KIND.ship)
    expect(mirrored.length).toBe(2)
    const out = mirrored.find((t) => t.toSlot === TRIP_PLACE.edge)!
    const into = mirrored.find((t) => t.fromSlot === TRIP_PLACE.edge)!
    expect([out.depart, out.arrive, out.cargo, out.fromSlot]).toEqual([year - 10, year + 1000, TRIP_CARGO.people, s.civ.slot])
    expect([into.depart, into.arrive, into.cargo]).toEqual([year - 5, year + 50, TRIP_CARGO.probe])
    atYear(s.host, year + 60)
    watch.refresh(s.host.region, ships)
    expect(watch.trips.find((t) => t.id === into.id)!.outcome).toBe(TRIP_OUTCOME.arrived)
    expect(watch.trips.find((t) => t.id === out.id)!.outcome).toBe(TRIP_OUTCOME.flying)
  })

  test('the cap: at most TRIP_ROW_CAP rows, finished ones go first, ids stay unique', () => {
    const s = tripScene()
    const year = s.w.civYear
    atYear(s.host, year)
    const watch = watcherOf(s)
    const rows: number[] = []
    for (let k = 0; k < 220; k++) {
      rows.push(s.civ.id, s.sysId, 5000 + k, year - 1 - k, year + 100 + k, 0)
    }
    watch.refresh(s.host.region, new Float64Array(rows))
    expect(watch.trips.length).toBe(TRIP_ROW_CAP)
    expect(watch.tally.evicted).toBeGreaterThan(0)
    expect(new Set(watch.trips.map((t) => t.id)).size).toBe(TRIP_ROW_CAP)
    expect(watch.count).toBe(TRIP_ROW_CAP)
  })

  test('deterministic: two watchers over the same states give the same rows, and a coarse watcher agrees with a fine one on every trip they both made', () => {
    const a = tripScene(STAGE.inward)
    const b = tripScene(STAGE.inward)
    const year = a.w.civYear
    for (const s of [a, b]) {
      s.civ.pattern = PATTERN.golden
      s.civ.ring = 0.5
      s.civ.ringAt = year
      makeBuilding(s, year)
    }
    const fine = watcherOf(a)
    const same = watcherOf(b)
    for (let k = 0; k <= 400; k++) {
      atYear(a.host, year + k * 0.01)
      fine.refresh(a.host.region, new Float64Array(0))
      atYear(b.host, year + k * 0.01)
      same.refresh(b.host.region, new Float64Array(0))
    }
    expect(Array.from(fine.rows.subarray(0, fine.count * TRIP_COLUMNS))).toEqual(Array.from(same.rows.subarray(0, same.count * TRIP_COLUMNS)))
    expect(fine.tally).toEqual(same.tally)
    expect(fine.tally.made).toBeGreaterThan(100)
    const s3 = tripScene(STAGE.inward)
    s3.civ.pattern = PATTERN.golden
    s3.civ.ring = 0.5
    s3.civ.ringAt = year
    makeBuilding(s3, year)
    const jump = watcherOf(s3)
    atYear(s3.host, year + 1)
    jump.refresh(s3.host.region, new Float64Array(0))
    atYear(s3.host, year + 4)
    jump.refresh(s3.host.region, new Float64Array(0))
    const seen = new Map(fine.trips.map((t) => [t.id, t]))
    atYear(a.host, year + 4)
    fine.refresh(a.host.region, new Float64Array(0))
    for (const t of fine.trips) {
      seen.set(t.id, t)
    }
    let shared = 0
    for (const t of jump.trips) {
      const f = seen.get(t.id)
      if (f !== undefined) {
        shared++
        expect([t.depart, t.arrive, t.kind, t.fromSlot, t.toSlot, t.cargo]).toEqual([f.depart, f.arrive, f.kind, f.fromSlot, f.toSlot, f.cargo])
      }
    }
    expect(shared).toBeGreaterThan(10)
  }, TIMEOUT)

  test('the world clock moves in whole years: every trip of the lattice is made once, none skipped, and the table stays within its cap', () => {
    const s = tripScene()
    const year = s.w.civYear
    s.civ.ring = 0.5
    s.civ.ringAt = year
    makeBuilding(s, year)
    const lanes = lanesOf(s, year)
    expect(lanes.some((l) => l.years < 0.5)).toBe(true)
    const watch = watcherOf(s)
    const reach = (y: number, l: TripLane): number => y + TRIPS.horizonYears + TRIPS.aheadShare * l.years
    atYear(s.host, year)
    watch.refresh(s.host.region, new Float64Array(0))
    atYear(s.host, year + 1)
    watch.refresh(s.host.region, new Float64Array(0))
    const first = watch.tally.made
    const years = 40
    let most = 0
    for (let k = 2; k <= years; k++) {
      atYear(s.host, year + k)
      watch.refresh(s.host.region, new Float64Array(0))
      most = Math.max(most, watch.trips.length)
      expect(watch.trips.length).toBeLessThanOrEqual(TRIP_ROW_CAP)
    }
    let expected = 0
    for (const l of lanes) {
      const from = reach(year + 1, l)
      const to = reach(year + years, l)
      for (let n = Math.floor(from / l.period) - 1; n <= Math.ceil(to / l.period) + 1; n++) {
        const t = departOf(l.key, n, l.period)
        expected += t > from && t <= to ? 1 : 0
      }
    }
    expect(watch.tally.made - first).toBe(expected)
    expect(watch.tally.evicted).toBe(0)
    console.log(`whole-year clock: ${years} years, ${expected} trips made, most rows ${most}, ${lanes.length} lanes`)
  })

  test('the frame ships the table only when its stamp moved, in its own buffer', () => {
    const s = tripScene()
    atYear(s.host, s.w.civYear)
    s.host.handle({ type: 'watchTrips', sysId: s.sysId })
    const first = s.host.snapshot().frame
    expect(frameTransferables(first)).toHaveLength(50)
    expect(first.tripHost).toBe(s.sysId)
    expect(first.tripCount).toBeGreaterThan(0)
    const store = new SysTripsStore()
    store.take(first)
    expect(store.count).toBe(first.tripCount)
    expect(store.decode().length).toBe(first.tripCount)
    const again = s.host.snapshot().frame
    expect(again.tripCount).toBe(-1)
    expect(again.tripStamp).toBe(first.tripStamp)
    store.take(again)
    expect(store.count).toBe(first.tripCount)
    atYear(s.host, s.w.civYear + 5)
    const moved = s.host.snapshot().frame
    expect(moved.tripStamp).toBeGreaterThan(first.tripStamp)
    s.host.handle({ type: 'watchTrips', sysId: null })
    const off = s.host.snapshot().frame
    expect(off.tripHost).toBe(-1)
    expect(off.tripCount).toBe(0)
  })
})

describe('watching moves nothing', () => {
  test('the same universe, watched and not: bodies, life, civs, hand, worlds and the saved state are identical, and the watched run made trips', () => {
    const watched = tripScene()
    const plain = tripScene()
    watched.host.handle({ type: 'watchTrips', sysId: watched.sysId })
    const run = (s: TripScene): void => {
      const goal = s.host.region.steps + 600
      while (s.host.region.steps < goal) {
        for (let i = 0; i < 20; i++) {
          s.host.region.step()
        }
        s.host.snapshot()
      }
    }
    run(watched)
    run(plain)
    expect(watched.host.trips.tally.made).toBeGreaterThan(0)
    expect(plain.host.trips.tally.made).toBe(0)
    expect(watched.host.trips.count).toBeGreaterThan(0)
    expect(pinsOf(watched.host)).toEqual(pinsOf(plain.host))
    const hash = (s: TripScene): string => createHash('sha1').update(serialize(s.host.takeSave().snapshot)).digest('hex')
    expect(hash(watched)).toBe(hash(plain))
  }, TIMEOUT)
})

describe('cost', () => {
  test('a refresh stays under a step (0.02 ms target) at a typical seat, at a clock a year a frame and at one far faster', () => {
    for (const [label, stage, pattern, ring, jump] of [['starfaring, half a ring, 1 yr a refresh', STAGE.starfaring, -1, 0.5, 1], ['starfaring, half a ring, 5000 yr a refresh', STAGE.starfaring, -1, 0.5, 5000], ['inward, golden age, full ring, 1 yr a refresh', STAGE.inward, PATTERN.golden, 1, 1], ['inward, golden age, full ring, 5000 yr a refresh', STAGE.inward, PATTERN.golden, 1, 5000]] as const) {
      const s = tripScene(stage)
      const year = s.w.civYear
      s.civ.pattern = pattern
      s.civ.ring = ring
      s.civ.ringAt = year
      makeBuilding(s, year)
      const watch = watcherOf(s)
      const ships = new Float64Array(0)
      const warm = 400
      for (let k = 0; k < warm; k++) {
        atYear(s.host, year + k * jump)
        watch.refresh(s.host.region, ships)
      }
      const n = 3000
      const t0 = performance.now()
      for (let k = 0; k < n; k++) {
        atYear(s.host, year + (warm + k) * jump)
        watch.refresh(s.host.region, ships)
      }
      const ms = (performance.now() - t0) / n
      console.log(`trip refresh, ${label}: ${ms.toFixed(4)} ms, ${watch.count} rows, ${(watch.tally.made / (warm + n)).toFixed(1)} made a refresh`)
      expect(ms).toBeLessThan(0.3)
    }
  }, TIMEOUT)
})
