import { doneAt, LineWay } from '../way/lineWay'
import { OWN_PART } from '../way/way.constants'
import { WayPace, wayClock } from '../way/wayClock'
import { TownGlow } from './townGlow'
import { stampRoads, stampTown, stampTowns, turnedBy, type TownFrame } from './townStamp'
import type { TownSite } from './townSite'
import type { RoadLights, TownSites } from './townSites'

interface Turning {
  was: TownSite | null
  now: TownSite | null
  start: number
  end: number
}

const alike = (a: TownSite | null, b: TownSite | null): boolean => a === b || (a !== null && b !== null && a.cls === b.cls && a.reach === b.reach && a.top === b.top)

/* The towns one globe shows. When they change, each that differs takes its turn (LB-142): its new lights come over its old ones one by one, a new town lights up, a lost one goes dark, and the roads between them grow from town to town. Null for a globe whose towns are not to be seen: it clears and comes back at once. */
export class TownLights {
  readonly glow = new TownGlow()
  private readonly pace = new WayPace()
  private now: TownSites | null = null
  private world = Number.NaN
  private readonly turning = new Map<number, Turning>()
  private readonly links = new LineWay<RoadLights>()

  /* Moves whenever the lights do. */
  get stamp(): number {
    return this.pace.stamp
  }

  update(sites: TownSites | null, world: number, R: number): void {
    const last = this.now
    const jumps = this.pace.jumps()
    const fresh = sites !== last && (jumps || wayClock.stands)
    if (world !== this.world || sites === null || last === null || fresh || (this.moving && (jumps || this.pace.held()))) {
      if (world !== this.world || sites !== last || this.moving) {
        this.turning.clear()
        this.links.settle(sites?.links ?? [])
        this.pace.stamp++
      }
    } else if (sites !== last) {
      this.feed(last, sites)
    }
    this.world = world
    this.now = sites
    if (this.moving) {
      this.pace.tick(R)
    }
  }

  /* The next towns are shown as they are. */
  settle(): void {
    this.pace.forget()
  }

  private get moving(): boolean {
    return this.turning.size > 0 || this.links.moving
  }

  private feed(last: TownSites, sites: TownSites): void {
    const now = wayClock.now
    const span = this.pace.span()
    const before = new Map(last.sites.map((t) => [t.cell, t]))
    const after = new Map(sites.sites.map((t) => [t.cell, t]))
    for (const cell of new Set([...before.keys(), ...after.keys()])) {
      const next = after.get(cell) ?? null
      const known = this.turning.get(cell)
      if (known !== undefined) {
        known.now = next
      } else if (!alike(before.get(cell) ?? null, next)) {
        const was = before.get(cell) ?? null
        const start = now + span * (1 - OWN_PART) * ((next ?? was) as TownSite).phase
        this.turning.set(cell, { was, now: next, start, end: start + span * OWN_PART })
      }
    }
    this.links.feed(sites.links, now, span)
  }

  draw(on: Omit<TownFrame, 'glow'>): void {
    const f = { ...on, glow: this.glow }
    this.glow.clear()
    const towns = this.now
    if (towns === null) {
      return
    }
    const now = wayClock.now
    this.links.step(now)
    for (const [cell, t] of this.turning) {
      if (t.end <= now) {
        this.turning.delete(cell)
      }
    }
    if (!this.moving) {
      stampTowns(f, towns)
      return
    }
    const turned = turnedBy(f.s)
    stampRoads(f, this.links.shown, turned)
    const rest = new Map(towns.sites.map((site) => [site.cell, site]))
    for (const [cell, t] of this.turning) {
      const done = doneAt(t.start, t.end, now)
      rest.delete(cell)
      if (t.was !== null) {
        stampTown(f, t.was, turned, towns.afloat, done, 1)
      }
      if (t.now !== null) {
        stampTown(f, t.now, turned, towns.afloat, 0, done)
      }
    }
    for (const site of rest.values()) {
      stampTown(f, site, turned, towns.afloat, 0, 1)
    }
  }
}
