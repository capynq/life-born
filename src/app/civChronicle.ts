import type { SimEvent } from '../engine/events'
import { TP } from '../systems/civ/config'

/* What the page hears about each civilisation's turning points while it is open (LB-124 card): the year and the answer of each decided turning point, and who met whom and when. The frame only carries which turning points happened (tpMask), so after a reload the card shows them without a year or an answer. A contact turning point opens one year after the meeting that caused it (systems/civ/contact.ts and turns.ts), so the civ it is about is the one met a year before it opened (with no opening heard, the card names the civ met last). Kept for the page's life, small: a few rows per civ. */

export interface HeardTurn {
  tp: number
  option: number
  year: number
  /* The civ met, for a contact; -1 otherwise. */
  other: number
}

export class CivChronicle {
  private readonly turns = new Map<number, HeardTurn[]>()
  private readonly met = new Map<number, Map<number, number>>()
  private readonly cause = new Map<number, number>()
  /* Bumps on every change, for a reader's cache. */
  rev = 0

  noteEvent(event: SimEvent): void {
    if (event.type === 'civContact') {
      this.meet(event.civ, event.other, event.year)
      this.meet(event.other, event.civ, event.year)
      this.rev++
    } else if (event.type === 'civTurn' && event.tp === TP.contact && event.option < 0) {
      this.cause.set(event.civ, this.metAt(event.civ, event.year - 1))
    } else if (event.type === 'civTurn' && event.option >= 0) {
      const cause = event.tp === TP.contact ? (this.cause.get(event.civ) ?? -1) : -1
      const other = event.tp !== TP.contact ? -1 : cause >= 0 ? cause : this.latestMet(event.civ)
      const list = this.turns.get(event.civ) ?? []
      list.push({ tp: event.tp, option: event.option, year: event.year, other })
      this.turns.set(event.civ, list)
      this.rev++
    }
  }

  turnsOf(civ: number): readonly HeardTurn[] {
    return this.turns.get(civ) ?? []
  }

  metOf(civ: number): ReadonlyMap<number, number> {
    return this.met.get(civ) ?? EMPTY
  }

  private meet(civ: number, other: number, year: number): void {
    const map = this.met.get(civ) ?? new Map<number, number>()
    if (!map.has(other)) {
      map.set(other, year)
    }
    this.met.set(civ, map)
  }

  /* The first civ met in `year`, or -1. */
  /* For a contact answered with no opening heard: the civ met last, the card's best guess. */
  private latestMet(civ: number): number {
    let best = -1
    let year = Number.NEGATIVE_INFINITY
    for (const [other, at] of this.metOf(civ)) {
      if (at >= year) {
        best = other
        year = at
      }
    }
    return best
  }

  private metAt(civ: number, year: number): number {
    for (const [other, at] of this.metOf(civ)) {
      if (Math.abs(at - year) < 0.5) {
        return other
      }
    }
    return -1
  }
}

const EMPTY: ReadonlyMap<number, number> = new Map()
