import type { TripCraft } from '../render/trafficTypes'
import { FLASH_S } from '../render/sceneTraffic.constants'
import { TripBook, type TripRows } from './tripBook'
import { TripClock } from './tripClock'

/* What the system view needs of the watched system's real trips (LB-133 sysTrips), once a tick: the trip clock's year and pace, the trips placed at that year, the builders still to leave, the system they belong to and whether the worker still sends its rows. */
export interface TripView {
  trips: readonly TripCraft[]
  tripsDue: readonly TripCraft[]
  tripSys: number
  tripLive: boolean
  tripYear: number
  tripPace: number
}

export class TripScene {
  readonly clock = new TripClock()
  readonly book = new TripBook()
  private rows: TripRows | null = null

  /* The worker's table (TripWatch's store), set once at wiring. */
  attach(rows: TripRows): void {
    this.rows = rows
  }

  /* One tick: the frame's world year, the commanded years a second (0 while paused or still) and the wall second. */
  step(frameYear: number, rate: number, at: number): void {
    if (this.rows === null) {
      return
    }
    this.book.take(this.rows, this.clock.step(frameYear, rate, at))
  }

  into(out: TripView): void {
    const year = this.clock.year
    out.tripSys = this.book.sys
    out.tripLive = this.rows !== null && this.rows.host >= 0 && this.rows.host === this.book.sys
    out.tripYear = year
    out.tripPace = this.clock.pace
    out.trips = this.rows === null || Number.isNaN(year) ? [] : this.book.craftAt(year, FLASH_S * this.clock.pace)
    out.tripsDue = this.rows === null || Number.isNaN(year) ? [] : this.book.dueAt(year)
  }

  /* The trips of system `sysId` in flight now by TRIP_KIND, null when the page holds none for it. */
  flying(sysId: number): number[] | null {
    return sysId !== this.book.sys || this.book.size === 0 || Number.isNaN(this.clock.year) ? null : this.book.flyingAt(this.clock.year)
  }
}
