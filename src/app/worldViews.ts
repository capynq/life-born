import { STAGE } from '../systems/civ/config'
import type { WorldPaintSource } from '../render/worldGlobe'
import { worldPaintKey } from '../render/worldGlobe'
import { countriesBySize, countryNameOf, townNameOf, buildWorldMap, type WorldMap } from '../render/worldMap'
import type { WorldView } from '../render/worldPaint'
import { countryHex, WORLD_PAINT_COST } from '../render/worldInk'
import { NONE } from '../systems/world/config'
import type { HomeWorldCard } from '../ui/worldBar'
import { WorldLands } from './worldLands'
import type { WorldLookup } from './worldLookup'
import { WorldWatch, type WorldPlace, type WorldRow, type WorldWatchSource } from './worldWatch'

/* The home world's views on the page (LB-124 W4): which view the player picked (Countries opens first on a world with a living civilisation), the page's copy of the world's land, and the map built from the watched world's detail, rebuilt once per detail. It hands the close-up and the card's portrait the same paint, and the card its row of counts. Until the detail lands a world shows its Natural globe and the counts from its row. */
export interface WorldViewsDeps {
  seed: number
  client: WorldWatchSource
  /* The civ watch mode follows, -1 for none. */
  watchedCiv(): number
  /* The world of a planet slot of a host star (null for none). */
  placeOf(starId: number, slot: number): WorldPlace | null
}

const VIEWS: readonly WorldView[] = ['countries', 'cities', 'natural']
const FLASH_HZ = 4
const sameWorld = (a: WorldPlace | null, b: WorldPlace | null): boolean => a !== null && b !== null && a.sysId === b.sysId && a.slot === b.slot

export class WorldViews {
  readonly watch: WorldWatch
  private readonly lands: WorldLands
  private view: WorldView = 'natural'
  private viewFor = ''
  /* The player picked this world's view: it holds until another world is shown; until then the view follows the world (Countries once it has any). */
  private picked = false
  private map: WorldMap | null = null
  private mapKey = ''
  private mapOf: WorldPlace | null = null
  private ticks = 0
  private flash = false
  private source: WorldPaintSource | null = null
  private largest: { version: number; list: HomeWorldCard['largest'] } = { version: -1, list: [] }

  constructor(private readonly d: WorldViewsDeps) {
    this.watch = new WorldWatch(d.client)
    this.lands = new WorldLands(d.seed)
  }

  /* Each tick, from the card phase: the selected planet's world (null for none) and the wall clock in seconds. */
  sync(selected: WorldPlace | null, realTime: number): void {
    this.ticks++
    const target = this.watch.sync(this.d.watchedCiv(), selected)
    this.flash = Math.floor(realTime * FLASH_HZ) % 2 === 0
    const key = selected === null ? '' : `${selected.sysId}:${selected.slot}`
    const row = selected === null ? null : this.watch.rowOf(selected.sysId, selected.slot)
    if (key !== this.viewFor) {
      this.viewFor = key
      this.picked = false
    }
    if (!this.picked) {
      this.view = row === null ? 'natural' : row.ended < 0 && row.countries > 0 ? 'countries' : row.ruins > 0 ? 'cities' : 'natural'
    }
    this.map = target === null ? null : this.mapFor(target)
    this.mapOf = this.map === null ? null : target
    this.source = null
  }

  private mapFor(target: WorldPlace): WorldMap | null {
    const row = this.watch.rowOf(target.sysId, target.slot)
    const detail = this.watch.detailOf(target.sysId, target.slot)
    if (row === null || detail === null) {
      return null
    }
    const land = this.lands.landOf(row, this.ticks)
    if (land === null) {
      return null
    }
    const key = `${row.civ}|${this.watch.detailStamp}|${land.seed}|${row.era}`
    if (key !== this.mapKey || this.map === null) {
      this.mapKey = key
      return buildWorldMap({ civ: row.civ, seed: land.seed, era: row.era, stage: row.stage, regions: detail.regions, countries: detail.countries, cities: detail.cities, wars: detail.wars }, land)
    }
    return this.map
  }

  get currentView(): WorldView {
    return this.view
  }

  setView(view: WorldView): void {
    this.view = view
    this.picked = true
    this.source = null
  }

  /* The paint for a world, when it is the one with a map and its view is not Natural. */
  paintFor(place: WorldPlace | null): WorldPaintSource | undefined {
    const map = this.map
    if (map === null || this.view === 'natural' || !sameWorld(place, this.mapOf)) {
      return undefined
    }
    const flash = map.warList.length > 0 && this.flash
    const key = worldPaintKey(map, this.view, flash)
    if (this.source === null || this.source.key !== key) {
      this.source = { map, view: this.view, flash, key }
    }
    return this.source
  }

  readonly closeWorld = (starId: number, slot: number): WorldPaintSource | undefined => (this.map === null ? undefined : this.paintFor(this.d.placeOf(starId, slot)))

  /* The card's row for a home world: the view picker, the counts and a war's two colours; null for any other world. */
  cardFor(place: WorldPlace | null): HomeWorldCard | null {
    const row = place === null ? null : this.watch.rowOf(place.sysId, place.slot)
    if (row === null) {
      return null
    }
    const map = sameWorld(place, this.mapOf) ? this.map : null
    const war = map === null ? null : warColours(map)
    const empty = row.countries === 0 && row.cities === 0 && row.ruins === 0
    return {
      view: this.view,
      ready: map !== null,
      pick: (view) => this.setView(view),
      views: VIEWS,
      countries: map?.alive ?? row.countries,
      cities: map?.living ?? row.cities,
      ruins: map?.ruins ?? row.ruins,
      wars: map?.warList.length ?? row.wars,
      war,
      ended: row.ended >= 0,
      note: empty ? emptyNote(row) : null,
      largest: map === null ? [] : this.largestOf(map),
    }
  }

  private largestOf(map: WorldMap): HomeWorldCard['largest'] {
    if (this.largest.version !== map.version) {
      this.largest = { version: map.version, list: countriesBySize(map).slice(0, 3).map((c) => ({ name: countryNameOf(map, c.id), hex: countryHex(c.colour) })) }
    }
    return this.largest.list
  }

  /* What the pointer is over on a home world's picture: the town on that cell, else the country that owns it. */
  nameAt(place: WorldPlace | null, cell: number): string {
    const map = sameWorld(place, this.mapOf) ? this.map : null
    if (map === null || cell < 0) {
      return ''
    }
    const region = map.land.cellRegion[cell]
    const town = map.towns.find((t) => t.region === region && !t.ruin && t.cell === cell) ?? map.towns.find((t) => t.region === region && !t.ruin)
    const owner = map.ownerCell[cell]
    const country = owner === NONE ? '' : countryNameOf(map, owner)
    if (town !== undefined && this.view === 'cities') {
      return `${townNameOf(map, town)}${town.capital ? ', capital' : ''}${country === '' ? '' : ` · ${country}`}`
    }
    return country
  }

  /* Dev: what the views hold now. */
  readout(): { target: WorldPlace | null; view: WorldView; map: { civ: number; version: number; countries: number; towns: number; wars: number; mode: number } | null; cost: typeof WORLD_PAINT_COST } {
    const m = this.map
    return { target: this.watch.watched, view: this.view, map: m === null ? null : { civ: m.civ, version: m.version, countries: m.alive, towns: m.living, wars: m.warList.length, mode: m.land.mode }, cost: WORLD_PAINT_COST }
  }
}

function warColours(map: WorldMap): [string, string] | null {
  const w = map.warList[0]
  return w === undefined ? null : [countryHex(map.colour[w.a & 255]), countryHex(map.colour[w.b & 255])]
}

function emptyNote(row: WorldRow): string {
  return row.stage === STAGE.rising ? 'Its peoples still wander: no countries yet' : 'No countries or cities on its map yet'
}

/* The page's views, wired: watch mode's civ and the lookup's systems (main.ts). */
export function worldViewsFor(seed: number, client: WorldWatchSource, civ: { readonly watching: { readonly watched: number } | null }, lookup: Pick<WorldLookup, 'systemIdOfBody'>): WorldViews {
  return new WorldViews({ seed, client, watchedCiv: () => civ.watching?.watched ?? -1, placeOf: (starId, slot) => ({ sysId: lookup.systemIdOfBody(starId), slot }) })
}
