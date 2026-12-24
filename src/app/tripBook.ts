import type { TripCraft } from '../render/trafficTypes'
import { TRIP_KIND, TRIP_OUTCOME, type SysTripsStore } from '../worker/sysTripsTables'
import { TRIP_KEEP_SHARE } from './systemTraffic.constants'

/* The page's copy of the watched system's real trips (LB-133 sysTrips), and where each is at a world year. Pure: the rows and the year come in. A row is copied when its table's stamp moves and kept by id until the trip is over on the page's own clock, since the worker drops a finished row after half its length and the page's year can trail the worker's by up to a year. A recall or a loss the table reports late is taken from where the craft is drawn then, so nothing jumps: a recalled craft turns back from that place at its own speed, a lost one flashes there. A trip not yet left that drops out of the table was never made (its lane went first) and is forgotten. A real launch (kind ship, a flight of thousands of years) is not kept here: the launch legs draw it. */

export type TripRows = Pick<SysTripsStore, 'host' | 'stamp' | 'count' | 'field'>

interface PageTrip extends TripCraft {
  /* Where and when the craft turned back (a recall) or was lost: NaN until the outcome is known. */
  turnU: number
  turnAt: number
  taken: number
}

function uAt(t: Pick<TripCraft, 'depart' | 'arrive'>, year: number): number {
  const span = t.arrive - t.depart
  return span > 0 ? Math.min(1, Math.max(0, (year - t.depart) / span)) : 1
}

export class TripBook {
  /* The system whose trips are held (-1 none): the last one the worker watched, kept after it stops so the craft in flight finish. */
  sys = -1
  private stamp = -1
  private takes = 0
  private readonly trips = new Map<number, PageTrip>()
  private readonly out: TripCraft[] = []
  private readonly due: TripCraft[] = []

  get size(): number {
    return this.trips.size
  }

  /* Takes the table when it changed, at world year `year`. */
  take(rows: TripRows, year: number): void {
    if (rows.host >= 0 && rows.host !== this.sys) {
      this.trips.clear()
      this.sys = rows.host
      this.stamp = -1
    }
    if (rows.host !== this.sys || rows.stamp === this.stamp) {
      return
    }
    this.stamp = rows.stamp
    this.takes++
    for (let r = 0; r < rows.count; r++) {
      if (rows.field(r, 'kind') === TRIP_KIND.ship) {
        continue
      }
      this.takeRow(rows, r, year)
    }
    for (const [id, t] of this.trips) {
      if (t.taken !== this.takes && t.depart > year) {
        this.trips.delete(id)
      }
    }
  }

  private takeRow(rows: TripRows, r: number, year: number): void {
    const id = rows.field(r, 'id')
    let t = this.trips.get(id)
    if (t === undefined) {
      t = { id, civ: rows.field(r, 'civ'), kind: rows.field(r, 'kind'), fromSlot: rows.field(r, 'fromSlot'), fromMoon: rows.field(r, 'fromMoon'), toSlot: rows.field(r, 'toSlot'), toSub: rows.field(r, 'toSub'), depart: rows.field(r, 'departYear'), arrive: rows.field(r, 'arriveYear'), cargo: rows.field(r, 'cargo'), outcome: TRIP_OUTCOME.flying, u: 0, back: false, flash: -1, turnU: Number.NaN, turnAt: Number.NaN, taken: 0 }
      this.trips.set(id, t)
    }
    t.taken = this.takes
    const outcome = rows.field(r, 'outcome')
    if (t.outcome === outcome) {
      return
    }
    t.outcome = outcome
    if (outcome === TRIP_OUTCOME.recalled || outcome === TRIP_OUTCOME.lost) {
      const when = Math.min(t.arrive, Math.max(rows.field(r, 'outcomeYear'), year, t.depart))
      t.turnAt = when
      t.turnU = uAt(t, when)
    }
  }

  /* Where trip `t` is at `year`, into t's u, back and flash; false when it is not drawn (not left yet, over, home again, or its flash done). `flashYears` is how long a loss's flash lasts in world years. */
  private place(t: PageTrip, year: number, flashYears: number): boolean {
    if (year < t.depart) {
      return false
    }
    t.flash = -1
    t.back = false
    const turned = !Number.isNaN(t.turnAt) && year >= t.turnAt
    if (turned && t.outcome === TRIP_OUTCOME.lost) {
      t.u = t.turnU
      t.flash = flashYears > 0 ? (year - t.turnAt) / flashYears : 1
      return t.flash < 1
    }
    if (turned && t.outcome === TRIP_OUTCOME.recalled) {
      t.u = t.turnU - (year - t.turnAt) / Math.max(1e-12, t.arrive - t.depart)
      t.back = true
      return t.u > 0
    }
    if (year >= t.arrive) {
      return false
    }
    t.u = uAt(t, year)
    return true
  }

  /* The trips drawn at `year` (one list reused each call), and the ones over for good let go. */
  craftAt(year: number, flashYears: number): readonly TripCraft[] {
    this.out.length = 0
    for (const [id, t] of this.trips) {
      if (this.place(t, year, flashYears)) {
        this.out.push(t)
      } else if (year >= t.depart && year > (Number.isNaN(t.turnAt) ? t.arrive : Math.max(t.arrive, t.turnAt)) + TRIP_KEEP_SHARE * (t.arrive - t.depart) + flashYears) {
        this.trips.delete(id)
      }
    }
    return this.out
  }

  /* The builders' trips told of but not yet left at `year` (one list reused each call). */
  dueAt(year: number): readonly TripCraft[] {
    this.due.length = 0
    for (const t of this.trips.values()) {
      if (t.kind === TRIP_KIND.builder && t.depart > year) {
        this.due.push(t)
      }
    }
    return this.due
  }

  /* The trips in flight at `year` by kind (TRIP_KIND), for the card. */
  flyingAt(year: number): number[] {
    const n = [0, 0, 0, 0]
    for (const t of this.trips.values()) {
      if (t.depart <= year && year < t.arrive && t.outcome !== TRIP_OUTCOME.lost && t.outcome !== TRIP_OUTCOME.recalled) {
        n[t.kind]++
      }
    }
    return n
  }

  /* The trip by id, as last placed. */
  get(id: number): TripCraft | undefined {
    return this.trips.get(id)
  }
}
