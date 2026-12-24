import type { RareKind } from '../../ui/rareKinds.constants'
import type { RareBody } from './rareKinds'

export const sameBody = (a: RareBody, b: RareBody): boolean => a.id === b.id && a.planet === b.planet && a.sun === b.sun

/* The player's way through one kind of rare thing: nearest first from where it began, round and round, until another kind is chosen. What comes later is added at its end. */
export class RareRoute {
  private kindNow: RareKind | null = null
  private stops: RareBody[] = []
  private place = -1

  get kind(): RareKind | null {
    return this.kindNow
  }

  /* From 1; 0 before the first step. */
  get at(): number {
    return this.place + 1
  }

  get stop(): RareBody | null {
    return this.stops[this.place] ?? null
  }

  /* `first` (what the tile shows) goes first and `last` (where the player is) goes last. */
  begin(kind: RareKind, bodies: readonly RareBody[], distance: (body: RareBody) => number, first: RareBody | null, last: (body: RareBody) => boolean): void {
    const rank = (body: RareBody): number => (last(body) ? Infinity : first !== null && sameBody(body, first) ? -1 : distance(body))
    this.kindNow = kind
    this.place = -1
    this.stops = bodies.map((body) => ({ body, rank: rank(body) })).sort((a, b) => a.rank - b.rank || a.body.id - b.body.id).map(({ body }) => body)
  }

  /* What is there now: those gone are left out, and the way goes on from the same place; with the stop itself gone it is at none. */
  sync(bodies: readonly RareBody[]): void {
    const kept = this.stops.map((stop) => bodies.some((body) => sameBody(stop, body)))
    const before = kept.slice(0, this.place + 1).filter(Boolean).length
    const stands = kept[this.place] === true
    const fresh = bodies.filter((body) => !this.stops.some((stop) => sameBody(stop, body)))
    this.stops = [...this.stops.filter((_, k) => kept[k]), ...fresh]
    this.place = stands ? before - 1 : -1
  }

  /* The next one that is still there, null when none is. */
  step(way: 1 | -1, there: (body: RareBody) => boolean): RareBody | null {
    const { length } = this.stops
    let at = this.place < 0 && way < 0 ? 0 : this.place
    for (let tries = 0; tries < length; tries++) {
      at = (at + way + length) % length
      if (there(this.stops[at])) {
        this.place = at
        return this.stops[at]
      }
    }
    return null
  }

  clear(): void {
    this.kindNow = null
    this.stops = []
    this.place = -1
  }
}
