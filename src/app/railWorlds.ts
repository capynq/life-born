import type { WorldRow } from './worldWatch'

/* The rail's world columns (LB-124 W4b, design 11): each living civ's home world as its row says, its era and its countries and cities. An unwatched world's row lags its civ (the sim ticks those few at a time), so the numbers are a recent past state, shown as they are. One rule keeps them honest: for the same world the rail never steps back in time, so a row older than the one already shown is ignored (the watched world's row is always at least as new as its detail, so rows are the one source). A civ with no living world record (it left its birth world or lost it) shows no counts at all, not zeros. */
export interface RailWorld {
  era: number
  countries: number
  cities: number
  year: number
}

/* The later of two readings of one world: `next` unless it is older than what was shown. */
export function laterWorld(shown: RailWorld | undefined, next: RailWorld): RailWorld {
  return shown !== undefined && next.year < shown.year ? shown : next
}

export class RailWorlds {
  private readonly shown = new Map<string, RailWorld>()

  of(civ: number, rows: readonly WorldRow[]): RailWorld | null {
    const row = rows.find((r) => r.civ === civ && r.ended < 0)
    if (row === undefined) {
      return null
    }
    const key = `${civ}:${row.sysId}:${row.slot}`
    const next = laterWorld(this.shown.get(key), { era: row.era, countries: row.countries, cities: row.cities, year: row.year })
    this.shown.set(key, next)
    return next
  }
}
