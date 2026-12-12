import type { Region } from '../engine/region'
import { colonySlotOf } from '../features/civs/colony'
import { presentPlanets } from '../features/civs/refresh'
import { CIV_SHIP_COLUMNS } from '../features/civs/frame'
import { civStateOf } from '../features/civs/state'
import { CIVS_ID, type CivState } from '../features/civs/types'
import { recordOf } from '../features/planetSystems/record'
import { hash32 } from '../sim/rng'
import { STAGE } from '../systems/civ/config'
import { LightTable } from '../systems/civ/lights'
import { swarmBuilding } from '../systems/civ/swarm'
import { tripLanesInto, type TripLane } from '../systems/civ/tripLanes'
import { recallYear, tripIdOf, departOf, unitOf } from '../systems/civ/trips'
import { TRIP_CARGO, TRIP_KIND, TRIP_OUTCOME, TRIP_PLACE, TRIPS } from '../systems/civ/trips.constants'
import type { CivWorld } from '../systems/civ/types'
import { GAME_MASS_PER_SUN } from '../systems/star'
import { IMPACT_COL, IMPACT_COLUMNS, IMPACT_FLAG } from './impactTables'
import { ImpactWatch } from './impactWatch'
import { TRIP_COL, TRIP_COLUMNS, TRIP_ROW_CAP, type SysTripTables } from './sysTripsTables'

const SHIP_KIND_COLONY = 0

export interface Trip {
  id: number
  civ: number
  kind: number
  fromSlot: number
  fromMoon: number
  toSlot: number
  toSub: number
  depart: number
  arrive: number
  cargo: number
  outcome: number
  outcomeYear: number
  /* The year a hit on an end world will lose the trip, Infinity for none. */
  doom: number
  lane: number
  /* The refresh that fixed the outcome (a finished trip stays for the refresh that shows it). */
  finishedAt: number
}

/* How long a finished trip of this length stays, in years. */
function keepOf(years: number): number {
  return Math.min(TRIPS.keepShare * years, TRIPS.keepMax)
}

export type ImpactSource = Pick<ImpactWatch, 'set' | 'refresh' | 'count' | 'rows'>

export interface TripTally {
  made: number
  arrived: number
  lost: number
  recalled: number
  evicted: number
  /* Outcomes by kind: byKind[kind][outcome] counts the trips of that kind that ended so. */
  byKind: number[][]
}

/* The page's watched system's real trips (LB-133 sysTrips): the worker's table for the one system `watchTrips` names. Pacing data: derived from the civ world, the system's planets and the host's coming hits, read-only; nothing here is saved, enters a digest, draws from the sim's rng or changes any sim result. Each lane of the system (systems/civ/tripLanes.ts: hops, shuttles, builders) sends one trip per period on a closed-form lattice (a trip is the same whenever it is made, `departOf`), made up to a trip's length ahead of its departure; a real launch from or to the system (the frame's civShips) is mirrored. A trip ends flying, arrived, lost (a real unshielded hit on an end world within TRIPS.lossWindow of its length of either end, or its people ending) or recalled (an event year strictly between its departure and arrival: the start of a dark age, a fall or a civil war, an unanswered brink ask, or for a builder the swarm stopping, filling or changing hands). The table is cached for the watched system only and re-derived at every civ year. */
export class SysTripsWatch {
  sysId = -1
  stamp = 0
  count = 0
  readonly rows = new Float64Array(TRIP_ROW_CAP * TRIP_COLUMNS)
  readonly tally: TripTally = { made: 0, arrived: 0, lost: 0, recalled: 0, evicted: 0, byKind: [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]] }
  trips: Trip[] = []
  private readonly lanes: TripLane[] = []
  private readonly byKey = new Map<number, TripLane>()
  private readonly last = new Map<number, number>()
  private readonly ids = new Set<number>()
  private world: CivWorld | null = null
  private light = -1
  private scanned = -1
  private lastYear = -1
  private lastSteps = -1
  private refreshNo = 0
  private sentStamp = -1

  /* `impacts` is the host's coming hits (a private ImpactWatch of the watched host); a test hands in its own rows. */
  constructor(private readonly impacts: ImpactSource = new ImpactWatch()) {}

  set(sysId: number | null): void {
    const next = sysId ?? -1
    if (next !== this.sysId) {
      this.sysId = next
      this.reset()
      this.stamp++
    }
  }

  private reset(): void {
    this.trips = []
    this.last.clear()
    this.ids.clear()
    this.byKey.clear()
    this.lanes.length = 0
    this.world = null
    this.light = -1
    this.scanned = -1
    this.lastYear = -1
    this.lastSteps = -1
    if (this.count > 0) {
      this.stamp++
    }
    this.count = 0
    this.impacts.set(null, null, false)
  }

  /* Re-derives the table when the civ year or the step moved since the last call. `ships` is the frame's civShips table when the caller has it (else the real launches are not mirrored). */
  refresh(region: Region, ships: Float64Array | null = null): void {
    if (this.sysId < 0) {
      return
    }
    const civ = region.civ
    if (civ === null || !region.installed.includes(CIVS_ID) || civ.yearAt(region.steps) === null) {
      this.clearIfAny()
      return
    }
    const year = civ.year()
    if (year === this.lastYear && region.steps === this.lastSteps) {
      return
    }
    const w = civStateOf(region).world
    if (w === null || !(w.lights instanceof LightTable) || w.lights.swarm === undefined || w.lights.flow === undefined) {
      this.clearIfAny()
      return
    }
    if (year < this.lastYear || w !== this.world) {
      this.reset()
      this.world = w
      this.impacts.set(null, null, false)
    }
    const slow = year - this.lastYear <= TRIPS.horizonYears
    this.lastYear = year
    this.lastSteps = region.steps
    this.refreshNo++
    const light = this.lightOf(w)
    const state = civStateOf(region)
    const host = light < 0 ? -1 : state.host[light]
    const record = host < 0 || region.bodies.indexOf(host) < 0 ? undefined : recordOf(region, host)
    if (record === undefined) {
      this.clearIfAny()
      return
    }
    const mass = region.bodies.mass[region.bodies.indexOf(host)] / GAME_MASS_PER_SUN
    this.impacts.set(host, null, false)
    this.impacts.refresh(region)
    tripLanesInto(this.lanes, w, { seed: region.seed, sysId: this.sysId, light, planets: presentPlanets(region, record), massSun: mass, year })
    this.byKey.clear()
    for (const lane of this.lanes) {
      this.byKey.set(lane.key, lane)
    }
    this.cancelOrphans(year)
    for (const lane of this.lanes) {
      this.spawn(lane, year, slow)
    }
    if (ships !== null) {
      this.mirrorShips(region, w, state, light, ships, year)
    }
    this.markDoom()
    this.resolve(w, light, year)
    this.expire(year)
    this.settle()
  }

  private clearIfAny(): void {
    if (this.trips.length > 0 || this.count > 0) {
      this.trips = []
      this.ids.clear()
      this.last.clear()
      this.count = 0
      this.stamp++
    }
    this.lastYear = -1
    this.lastSteps = -1
  }

  private lightOf(w: CivWorld): number {
    const g = w.graph
    if (this.light >= 0 && g.sys[this.light] === this.sysId) {
      return this.light
    }
    if (this.scanned === g.n) {
      return -1
    }
    this.scanned = g.n
    this.light = -1
    for (let j = 0; j < g.n; j++) {
      if (g.sys[j] === this.sysId) {
        this.light = j
        break
      }
    }
    return this.light
  }

  /* A trip that has not left whose lane is gone (the stage fell back, a dark age, a brink ask opened before its departure, a ring habitat gone) is never made. */
  private cancelOrphans(year: number): void {
    let kept = 0
    for (const trip of this.trips) {
      const lane = this.byKey.get(trip.lane)
      const gone = trip.kind !== TRIP_KIND.ship && trip.depart > year && (lane === undefined || trip.depart >= lane.until)
      if (gone) {
        this.ids.delete(trip.id)
        continue
      }
      this.trips[kept++] = trip
    }
    this.trips.length = kept
  }

  /* At a clock that moves a year or less between two refreshes the next refresh is a year away, so trips are made a year and their lead ahead: none of the lattice is skipped. A faster clock only gets the lead (the page cannot tell one trip from another then). */
  private spawn(lane: TripLane, year: number, slow: boolean): void {
    const horizon = Math.min(year + (slow ? TRIPS.horizonYears : 0) + TRIPS.aheadShare * lane.years, lane.until)
    const floor = year - lane.years
    const before = this.last.get(lane.key) ?? -Infinity
    let n = Math.floor(Math.max(floor, before) / lane.period)
    for (let burst = 0; burst < TRIPS.perLaneBurst + 3; burst++, n++) {
      const t = departOf(lane.key, n, lane.period)
      if (t <= before || t < floor) {
        continue
      }
      if (t > horizon) {
        break
      }
      this.last.set(lane.key, t)
      this.add(lane, n, t)
    }
  }

  private add(lane: TripLane, n: number, depart: number): void {
    const id = tripIdOf(lane.key, n)
    if (this.ids.has(id)) {
      return
    }
    const back = lane.both && n % 2 === 1
    const cargo = lane.cargo >= 0 ? lane.cargo : unitOf(hash32(id, 77)) < lane.peopleShare ? TRIP_CARGO.people : TRIP_CARGO.ore
    this.push({
      id,
      civ: lane.civ,
      kind: lane.kind,
      fromSlot: back ? lane.toSlot : lane.fromSlot,
      fromMoon: back ? lane.toSub : lane.fromMoon,
      toSlot: back ? lane.fromSlot : lane.toSlot,
      toSub: back ? lane.fromMoon : lane.toSub,
      depart,
      arrive: depart + lane.years,
      cargo,
      outcome: TRIP_OUTCOME.flying,
      outcomeYear: -1,
      doom: Infinity,
      lane: lane.key,
      finishedAt: -1,
    })
  }

  private push(trip: Trip): void {
    this.trips.push(trip)
    this.ids.add(trip.id)
    this.tally.made++
  }

  /* The real launches from or to this system: a colony ship or a probe on its real flight years (the frame's civShips: civ, from, to, launch, arrive, kind), its end in the system a world of the seat or the colony rule's, its other end the system's edge. */
  private mirrorShips(region: Region, w: CivWorld, state: CivState, light: number, ships: Float64Array, year: number): void {
    for (let o = 0; o + CIV_SHIP_COLUMNS <= ships.length; o += CIV_SHIP_COLUMNS) {
      const from = ships[o + 1]
      const to = ships[o + 2]
      if ((from !== this.sysId && to !== this.sysId) || ships[o + 3] > year) {
        continue
      }
      const civId = ships[o]
      const launch = ships[o + 3]
      const arrive = ships[o + 4]
      const id = hash32(hash32(civId, from), hash32(to, launch))
      if (this.ids.has(id) || year - arrive > keepOf(arrive - launch)) {
        continue
      }
      const civ = w.civs[civId]
      const seatHere = civ !== undefined && (civ.seatLight ?? civ.home) === light
      const slot = seatHere ? (civ.seatSlot ?? civ.slot) : colonySlotOf(region, state, w, light, civId)
      const out = from === this.sysId
      this.push({
        id,
        civ: civId,
        kind: TRIP_KIND.ship,
        fromSlot: out ? slot : TRIP_PLACE.edge,
        fromMoon: -1,
        toSlot: out ? TRIP_PLACE.edge : slot,
        toSub: -1,
        depart: launch,
        arrive,
        cargo: ships[o + 5] === SHIP_KIND_COLONY ? TRIP_CARGO.people : TRIP_CARGO.probe,
        outcome: TRIP_OUTCOME.flying,
        outcomeYear: -1,
        doom: Infinity,
        lane: -1,
        finishedAt: -1,
      })
    }
  }

  /* A flying trip whose end world has a real unshielded hit coming within the window of its departure or its arrival is lost at the hit's year. The rows leave the table when the hit is applied, so the year is kept on the trip. */
  private markDoom(): void {
    const { impacts } = this
    if (impacts.count === 0) {
      return
    }
    for (const trip of this.trips) {
      if (trip.outcome !== TRIP_OUTCOME.flying || trip.kind === TRIP_KIND.ship) {
        continue
      }
      const window = TRIPS.lossWindow * (trip.arrive - trip.depart)
      for (let k = 0; k < impacts.count; k++) {
        const o = k * IMPACT_COLUMNS
        const slot = impacts.rows[o + IMPACT_COL.slot]
        const hit = impacts.rows[o + IMPACT_COL.hitYear]
        if (slot !== trip.fromSlot && slot !== trip.toSlot) {
          continue
        }
        if ((impacts.rows[o + IMPACT_COL.flags] & IMPACT_FLAG.shielded) !== 0) {
          trip.doom = trip.doom === hit ? Infinity : trip.doom
          continue
        }
        if (hit >= trip.depart && hit <= trip.arrive && (hit - trip.depart <= window || trip.arrive - hit <= window)) {
          trip.doom = Math.min(trip.doom, hit)
        }
      }
    }
  }

  /* The year a builder's swarm stopped growing (it filled, went derelict, changed hands or its owner paused it), Infinity while it grows. */
  private builderStop(w: CivWorld, light: number, trip: Trip, year: number): number {
    const t = w.lights
    const owner = t.owner[light]
    const s = t.slotOf[light]
    if (owner !== trip.civ || s < 0) {
      return owner < 0 ? Math.min(year, t.swarmAt[light] >= 0 ? t.swarmAt[light] : year) : Math.min(year, s < 0 ? year : t.since[s])
    }
    const civ = w.civs[owner]
    if (swarmBuilding(civ, t, s, light)) {
      return Infinity
    }
    if (t.swarm[light] >= 1) {
      return Math.min(year, t.swarmAt[light])
    }
    const g = recallYear(civ)
    return Number.isFinite(g) ? g : year
  }

  private finish(trip: Trip, outcome: number, at: number): void {
    trip.outcome = outcome
    trip.outcomeYear = at
    trip.finishedAt = this.refreshNo
    this.tally.byKind[trip.kind][outcome]++
    if (outcome === TRIP_OUTCOME.arrived) {
      this.tally.arrived++
    } else if (outcome === TRIP_OUTCOME.lost) {
      this.tally.lost++
    } else {
      this.tally.recalled++
    }
  }

  private resolve(w: CivWorld, light: number, year: number): void {
    for (const trip of this.trips) {
      if (trip.outcome !== TRIP_OUTCOME.flying || trip.depart > year) {
        continue
      }
      const civ = w.civs[trip.civ]
      const ended = civ === undefined || civ.stage === STAGE.ended ? Math.max(trip.depart, civ?.ended ?? year) : Infinity
      const lost = trip.kind === TRIP_KIND.ship ? Infinity : Math.min(trip.doom, ended)
      let recalled = Infinity
      if (civ !== undefined && trip.kind !== TRIP_KIND.ship) {
        const stop = trip.kind === TRIP_KIND.builder ? this.builderStop(w, light, trip, year) : recallYear(civ)
        recalled = stop > trip.depart && stop < trip.arrive && stop <= year ? stop : Infinity
      }
      const arrived = trip.arrive <= year ? trip.arrive : Infinity
      const first = Math.min(lost, recalled, arrived)
      if (first > year || !Number.isFinite(first)) {
        continue
      }
      if (lost <= recalled && lost <= arrived && lost <= year) {
        this.finish(trip, TRIP_OUTCOME.lost, lost)
      } else if (recalled <= arrived) {
        this.finish(trip, TRIP_OUTCOME.recalled, recalled)
      } else {
        this.finish(trip, TRIP_OUTCOME.arrived, arrived)
      }
    }
  }

  /* Drops the finished trips that have stayed for half their own length (an arrival at once, since the clock has moved on; a loss or a recall for at least the refresh that fixed it), then, past the cap, the oldest finished and the furthest scheduled. A trip stays for the refresh that finished it. */
  private expire(year: number): void {
    let kept = 0
    for (const trip of this.trips) {
      const spent = year - trip.outcomeYear > keepOf(trip.arrive - trip.depart)
      const over = trip.outcome !== TRIP_OUTCOME.flying && spent && (trip.outcome === TRIP_OUTCOME.arrived || trip.finishedAt < this.refreshNo)
      if (over) {
        this.ids.delete(trip.id)
      } else {
        this.trips[kept++] = trip
      }
    }
    this.trips.length = kept
    const over = this.trips.length - TRIP_ROW_CAP
    if (over > 0) {
      this.evict(over, year)
    }
  }

  /* Drops `over` trips: the oldest finished ones first, then the furthest scheduled, then the latest flying. */
  private evict(over: number, year: number): void {
    const rank = (trip: Trip): number => {
      if (trip.outcome !== TRIP_OUTCOME.flying) {
        return trip.finishedAt < this.refreshNo ? trip.outcomeYear - 4e12 : 4e12 - trip.outcomeYear
      }
      return trip.depart > year ? 8e12 - trip.depart : 12e12 - trip.depart
    }
    const order = this.trips.map((trip, i) => ({ i, r: rank(trip) })).sort((a, b) => a.r - b.r || a.i - b.i)
    const gone = new Set<number>()
    for (let k = 0; k < over; k++) {
      gone.add(order[k].i)
    }
    const kept: Trip[] = []
    this.trips.forEach((trip, i) => {
      if (gone.has(i)) {
        this.ids.delete(trip.id)
        this.tally.evicted++
      } else {
        kept.push(trip)
      }
    })
    this.trips = kept
  }

  /* Makes the trips the current rows, and moves the stamp only when their content differs. */
  private settle(): void {
    const { rows } = this
    let same = this.trips.length === this.count
    let o = 0
    for (let i = 0; i < this.trips.length; i++, o += TRIP_COLUMNS) {
      const t = this.trips[i]
      same = same && rows[o + TRIP_COL.id] === t.id && rows[o + TRIP_COL.outcome] === t.outcome && rows[o + TRIP_COL.arriveYear] === t.arrive && rows[o + TRIP_COL.departYear] === t.depart && rows[o + TRIP_COL.outcomeYear] === t.outcomeYear
      rows[o + TRIP_COL.id] = t.id
      rows[o + TRIP_COL.civ] = t.civ
      rows[o + TRIP_COL.kind] = t.kind
      rows[o + TRIP_COL.fromSlot] = t.fromSlot
      rows[o + TRIP_COL.fromMoon] = t.fromMoon
      rows[o + TRIP_COL.toSlot] = t.toSlot
      rows[o + TRIP_COL.departYear] = t.depart
      rows[o + TRIP_COL.arriveYear] = t.arrive
      rows[o + TRIP_COL.cargo] = t.cargo
      rows[o + TRIP_COL.outcome] = t.outcome
      rows[o + TRIP_COL.outcomeYear] = t.outcomeYear
      rows[o + TRIP_COL.toSub] = t.toSub
    }
    if (!same) {
      this.count = this.trips.length
      this.stamp++
    }
  }

  /* The frame's tables: the system, the stamp, the rows only when the stamp moved since the last frame (tripCount -1 otherwise). */
  fillFrame(region: Region, frame: SysTripTables & { civShips: Float64Array }): void {
    this.refresh(region, frame.civShips)
    frame.tripHost = this.sysId
    frame.tripStamp = this.stamp
    if (this.stamp === this.sentStamp) {
      frame.tripCount = -1
      return
    }
    this.sentStamp = this.stamp
    frame.tripCount = this.count
    frame.tripRows.set(this.rows.subarray(0, this.count * TRIP_COLUMNS))
  }
}
