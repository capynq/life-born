import { cellHash } from '../../surface/lifePaint'
import { NONE } from '../../systems/world/config'
import type { WorldMap, WorldRoute, WorldTown } from '../worldMap'
import { mainRoads } from '../worldRoads'
import { warBand } from '../worldWarBand'
import type { WarMark } from '../worldWar'
import { BattleWay, pairOf } from './battleWay'
import { CellFlow } from './cellFlow'
import { LineWay, type Line, type ShownLine } from './lineWay'
import { ScarWay } from './scarWay'
import { TownWay } from './townWay'
import { FRONT_SALT, RING_S } from './way.constants'
import { WayPace, wayClock } from './wayClock'

/* A ring round a town a war has just taken (or sacked), thinning out. */
export interface TownRing {
  cell: number
  razed: boolean
  alpha: number
}

/* What a home world shows part way from one known state to the next: read in place of the same facts of its map. */
export interface WorldLook {
  /* Per land cell: its owner, 1 in a war's stripes, and 1 where the land shows through the colour of a world's one country. */
  owners: Uint8Array
  band: Uint8Array
  solo: Uint8Array
  devast: Float32Array
  colour: Uint8Array
  towns: readonly WorldTown[]
  burning: ReadonlySet<number>
  roads: Iterable<ShownLine<WorldRoute>>
  rings: readonly TownRing[]
  /* The cell a war's battle mark has come to, by pairOf its two countries. */
  battles: ReadonlyMap<number, number>
  /* Whether a cell on the line between two countries burns red. */
  redAt(cell: number, a: number, b: number): boolean
}

interface Ring {
  cell: number
  razed: boolean
  start: number
}

function warPairs(map: WorldMap): Line[] {
  return [...map.wars].flatMap((pair) => (pair >> 8 < (pair & 255) ? [{ a: pair >> 8, b: pair & 255 }] : []))
}

/* The way one globe shows a home world's changes in its views (LB-142): fed each map as the page gets it, it goes from what it shows to what that map says, never past it, within a second. A map of another world or record, one that lands while the clock stands, a globe not drawn for a while and reduced motion show the map as it is; `look` is null whenever nothing is on its way, so a settled globe is drawn from its map alone. */
export class WorldWay {
  readonly pace = new WayPace()
  private map: WorldMap | null = null
  private readonly owners = new CellFlow()
  private readonly band = new CellFlow()
  private readonly solo = new CellFlow()
  private readonly scars = new ScarWay()
  private readonly towns = new TownWay()
  private readonly roads = new LineWay<WorldRoute>()
  private readonly fronts = new LineWay<Line>()
  private readonly battles = new BattleWay()
  private readonly colour = new Uint8Array(256)
  private rings: Ring[] = []
  private readonly parts = [this.owners, this.band, this.solo, this.scars, this.towns, this.roads, this.fronts]

  private get moving(): boolean {
    return this.rings.length > 0 || this.battles.moving || this.parts.some((part) => part.moving)
  }

  follow(map: WorldMap, R: number, marks: readonly WarMark[] = []): void {
    const last = this.map
    const jumps = this.pace.jumps()
    const fresh = last !== map && (jumps || wayClock.stands)
    if (last === null || last.rec !== map.rec || last.land !== map.land || fresh || (this.moving && (jumps || this.pace.held()))) {
      this.settle(map)
      this.battles.settle(marks)
    } else if (last !== map) {
      this.feed(last, map, wayClock.now, this.pace.span())
    }
    this.battles.feed(marks, map.land, wayClock.now)
    if (this.moving) {
      this.pace.tick(R)
    }
  }

  private soloOf(map: WorldMap): Uint8Array {
    return new Uint8Array(map.ownerCell.length).fill(map.alive === 1 ? 1 : 0)
  }

  private settle(map: WorldMap): void {
    this.map = map
    this.owners.settle(map.ownerCell)
    this.band.settle(warBand(map).cells)
    this.solo.settle(this.soloOf(map))
    this.scars.settle(map.devast)
    this.towns.settle(map)
    this.roads.settle(mainRoads(map))
    this.fronts.settle(warPairs(map))
    this.colour.set(map.colour)
    this.rings = []
    this.pace.stamp++
  }

  /* Every new map is drawn at once, whatever of it is on its way: the views read more of it than changes here. */
  private feed(last: WorldMap, map: WorldMap, now: number, span: number): void {
    this.map = map
    this.pace.stamp++
    const seat = new Map(map.towns.filter((t) => t.capital).map((t) => [t.country, t.cell]))
    const newest = Math.max(-1, ...seat.keys())
    const { land } = map
    this.owners.feed(map.ownerCell, land, now, span, (id) => seat.get(id) ?? -1)
    this.band.feed(warBand(map).cells, land, now, span, () => -1)
    this.solo.feed(this.soloOf(map), land, now, span, () => seat.get(newest) ?? -1)
    this.scars.feed(map.devast, now, span)
    this.towns.feed(map, now, span, (cell) => this.owners.dueAt(cell))
    this.roads.feed(mainRoads(map), now, span)
    this.fronts.feed(warPairs(map), now, span)
    for (const c of map.countries) {
      this.colour[c.id & 255] = c.colour
    }
    this.ringTaken(last, map, now)
  }

  private ringTaken(last: WorldMap, map: WorldMap, now: number): void {
    for (const r of map.land.habList) {
      if (map.owner[r] === last.owner[r] || map.takenAt[r] === last.takenAt[r] || map.takenAt[r] < 0 || map.owner[r] === NONE || last.owner[r] === NONE) {
        continue
      }
      const town = last.towns.find((t) => t.region === r && !t.ruin)
      if (town !== undefined) {
        const due = this.owners.dueAt(town.cell)
        const after = map.towns.find((t) => t.id === town.id)
        this.rings = [...this.rings.filter((ring) => ring.cell !== town.cell), { cell: town.cell, razed: after === undefined || after.ruin, start: due < Infinity ? due : now }]
      }
    }
  }

  /* What to draw now. */
  look(): WorldLook | null {
    const now = wayClock.now
    for (const part of this.parts) {
      part.step(now)
    }
    if (this.map !== null) {
      this.battles.step(this.map.land, now)
    }
    this.rings = this.rings.filter((ring) => now < ring.start + RING_S)
    if (!this.moving) {
      return null
    }
    const red = new Map<number, number>()
    for (const { item, share } of this.fronts.shown) {
      red.set(pairOf(item.a, item.b), share).set(pairOf(item.b, item.a), share)
    }
    return {
      owners: this.owners.shown,
      band: this.band.shown,
      solo: this.solo.shown,
      devast: this.scars.shown,
      colour: this.colour,
      towns: this.towns.shown,
      burning: this.towns.burning,
      roads: this.roads.shown,
      rings: this.rings.flatMap((ring) => (now < ring.start ? [] : [{ cell: ring.cell, razed: ring.razed, alpha: 1 - (now - ring.start) / RING_S }])),
      battles: this.battles.shown,
      redAt: (cell, a, b) => cellHash(FRONT_SALT, cell) < (red.get(pairOf(a, b)) ?? 0),
    }
  }
}
