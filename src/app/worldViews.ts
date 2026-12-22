import { civName } from '../names/civNames'
import { STAGE } from '../systems/civ/config'
import type { WorldPaintSource } from '../render/worldGlobe'
import { worldPaintKey } from '../render/worldGlobe'
import { countriesBySize, countryNameOf, townNameOf, buildWorldMap, type EarlierRuin, type WorldMap } from '../render/worldMap'
import type { WorldView } from '../render/worldPaint'
import { countryHex, WORLD_PAINT_COST } from '../render/worldInk'
import { NONE } from '../systems/world/config'
import type { HomeWorldCard } from '../ui/worldBar'
import { indexOfId } from '../ui/selection'
import { starSystemSeed } from '../systems/seed'
import type { WorldDetail, WorldSnapshots } from '../worker/worldTables'
import type { FrameData } from '../worker/protocol'
import type { LandKey } from '../features/worlds/types'
import type { Land } from '../systems/world/land'
import { isCompact } from './worldChain'
import { EarlierRuins } from './worldEarlierRuins'
import { WorldLands } from './worldLands'
import { LookBackQueue } from './worldLookBackQueue'
import { ruinsOfRow, ruinsShownIn } from './worldRuins'
import type { WorldLookup } from './worldLookup'
import type { HomePlanet, WorldStripPort } from './worldStrip'
import { WorldWatch, type WorldPlace, type WorldRow, type WorldWatchSource } from './worldWatch'
import { WorldWarBook } from './worldWarBook'
import { FACE_ASK_TICKS } from './worldStrip.constants'
import { hasWarMarks, NO_WAR, pairFront, warSides, type WarLook, type WarMark } from '../render/worldWar'
import { WorldTraffic } from '../render/worldTraffic'
import { NO_TRAFFIC, planWorldTraffic } from '../render/worldTrafficPlan'
import { patternBusy } from './systemTraffic'

/* The home world's views on the page (LB-124 W4): which view the player picked (Countries opens first on a world with a living civilisation), the page's copy of the world's land (a world whose land key changes keeps showing its old map until the new land is built, then swaps), and the map built from the watched world's detail, rebuilt once per detail. It hands the close-up and the card's portrait the same paint, and the card its row of counts. Until the detail lands a world shows its Natural globe and the counts from its row. */
export interface WorldViewsDeps {
  seed: number
  client: WorldWatchSource
  /* The civ watch mode follows, -1 for none. */
  watchedCiv(): number
  /* The civ the clock's hold looks at (CivHold.lookedCiv), -1 for none. */
  lookedCiv?(): number
  /* The world of a planet slot of a host star (null for none). */
  placeOf(starId: number, slot: number): WorldPlace | null
  /* Look back (LB-124 W4b): ask the worker for a world record's snapshots (by record id), and the home planet's picture inputs. */
  lookBack?(rec: number): void
  planetOf?(row: WorldRow): HomePlanet | null
  /* The civ year (the frame's world year): an ended world shows only the ruins the sim's rule keeps for it. Without it every ruin is shown. */
  civYear?(): number
  /* Whether a civ still lives among the stars (the page's civ rows): an ended record of a living people reads as where they rose, not as their end. Without it every ended record is an ended people. */
  lives?(civ: number): boolean
  /* The traffic clock (seconds the flow has moved, still while paused) and a living people's stage, pattern, ring and seat (LB-133): the globe's traffic. Without them nothing moves. */
  flow?(): number
  people?(civ: number): TrafficCiv | undefined
}

export interface TrafficCiv {
  stage: number
  pattern: number
  ring: number
  seatHost: number
  seatSlot: number
}

const VIEWS: readonly WorldView[] = ['countries', 'cities', 'natural']
const FLASH_HZ = 4
const LAND_BITS = 7
const sameWorld = (a: WorldPlace | null, b: WorldPlace | null): boolean => a !== null && b !== null && a.sysId === b.sysId && a.slot === b.slot

export class WorldViews implements WorldStripPort {
  readonly watch: WorldWatch
  private readonly lands: WorldLands
  private view: WorldView = 'natural'
  private viewFor = ''
  /* The player picked this world's view: it holds until another world is shown; until then the view follows the world (Countries once it has any). */
  private picked = false
  private map: WorldMap | null = null
  private mapKey = ''
  private mapPlace: WorldPlace | null = null
  private ticks = 0
  private flash = false
  private source: WorldPaintSource | null = null
  private largest: { version: number; list: HomeWorldCard['largest'] } = { version: -1, list: [] }
  private readonly asks: LookBackQueue
  private readonly earlier = new EarlierRuins(this)
  /* The ruins earlier records left on the watched world, under its resettled head. */
  private under: readonly EarlierRuin[] = []
  private readonly wars = new WorldWarBook()
  private warLook: WarLook = NO_WAR
  /* A region of the watched world the player asked to see (the strip's war mark): the close-up turns to it once. */
  private faceAsk: { place: WorldPlace; region: number; seq: number; tick: number } | null = null
  private readonly traffic: WorldTraffic
  private trafficKey = ''

  constructor(private readonly d: WorldViewsDeps) {
    this.watch = new WorldWatch(d.client)
    this.lands = new WorldLands(d.seed)
    this.asks = new LookBackQueue(d.client.worlds, (rec) => d.lookBack?.(rec))
    this.traffic = new WorldTraffic(() => d.flow?.() ?? 0)
  }

  private get civYear(): number {
    return this.d.civYear?.() ?? Number.NEGATIVE_INFINITY
  }

  /* Each tick, from the card phase: the selected planet's world (null for none) and the wall clock in seconds. */
  sync(selected: WorldPlace | null, realTime: number): void {
    this.ticks++
    const target = this.watch.sync(this.d.watchedCiv(), selected, this.d.lookedCiv?.() ?? -1)
    this.flash = Math.floor(realTime * FLASH_HZ) % 2 === 0
    const key = selected === null ? '' : `${selected.sysId}:${selected.slot}`
    const row = selected === null ? null : this.watch.rowOf(selected.sysId, selected.slot)
    if (key !== this.viewFor) {
      this.viewFor = key
      this.picked = false
    }
    const head = target === null ? null : this.watch.rowOf(target.sysId, target.slot)
    this.under = head === null ? [] : this.earlier.under(head, this.watch.rows, this.civYear, realTime * 1000)
    if (!this.picked) {
      const under = sameWorld(selected, target) ? this.under.length : 0
      this.view = row === null ? 'natural' : row.ended < 0 && row.countries > 0 ? 'countries' : ruinsOfRow(row, this.civYear) + under > 0 ? 'cities' : 'natural'
    }
    this.map = target === null ? null : this.mapFor(target)
    this.mapPlace = this.map === null ? null : target
    if (this.map !== null) {
      this.wars.feed(this.map, realTime * 1000)
    }
    this.warLook = this.map === null ? NO_WAR : this.wars.lookAt(realTime * 1000)
    this.planTraffic(target)
    this.source = null
  }

  /* The watched world's traffic plan, made again when its map or its people's pattern, stage, ring or seat change. */
  private planTraffic(target: WorldPlace | null): void {
    const map = this.map
    const row = target === null || map === null ? null : this.watch.rowOf(target.sysId, target.slot)
    if (map === null || row === null || this.d.flow === undefined) {
      this.trafficKey = ''
      this.traffic.plan = NO_TRAFFIC
      return
    }
    const info = this.d.people?.(row.civ)
    const ended = row.ended >= 0 || info === undefined || info.stage === STAGE.ended
    const busy = info === undefined ? 0 : patternBusy(info.pattern)
    const seated = info !== undefined && info.seatHost === row.host && info.seatSlot === row.slot
    const spacefaring = info !== undefined && info.stage >= STAGE.spacefaring
    const ring = info?.ring ?? 0
    const key = `${map.version}|${ended}|${busy}|${seated}|${spacefaring}|${ring > 0}`
    if (key !== this.trafficKey) {
      this.trafficKey = key
      this.traffic.plan = planWorldTraffic(map, { ended, busy, spacefaring, ring, seated })
    }
  }

  /* The watched world's war marks now (LB-133). */
  get war(): WarLook {
    return this.warLook
  }

  /* The strip's war mark: turn the watched world's globe to a region. */
  face(region: number): void {
    const place = this.mapPlace
    if (place !== null && region >= 0) {
      this.faceAsk = { place, region, seq: (this.faceAsk?.seq ?? 0) + 1, tick: this.ticks }
    }
  }

  /* The ask, for a few ticks after it was made: a globe not in the close-up then is not turned later. */
  get faceGoal(): { place: WorldPlace; region: number; seq: number } | null {
    return this.faceAsk !== null && this.ticks - this.faceAsk.tick <= FACE_ASK_TICKS ? this.faceAsk : null
  }

  private mapFor(target: WorldPlace): WorldMap | null {
    const row = this.watch.rowOf(target.sysId, target.slot)
    const detail = this.watch.detailOf(target.sysId, target.slot)
    if (row === null || detail === null) {
      return null
    }
    const land = this.lands.landOf(row, this.ticks)
    if (land === null) {
      return this.map !== null && sameWorld(this.mapPlace, target) && this.map.rec === row.rec ? this.map : null
    }
    const fadeYear = row.ended >= 0 ? this.civYear : undefined
    const shown = fadeYear === undefined ? 0 : ruinsShownIn(detail.cities, fadeYear)
    const key = `${row.rec}|${this.watch.detailStamp}|${land.seed}|${row.cls}|${row.bits & LAND_BITS}|${row.tempK}|${row.era}|${shown}|${this.under.length === 0 ? '' : this.earlier.stamp}`
    if (key !== this.mapKey || this.map === null) {
      this.mapKey = key
      return buildWorldMap({ civ: row.civ, rec: row.rec, seed: land.seed, era: row.era, stage: row.stage, regions: detail.regions, countries: detail.countries, cities: detail.cities, wars: detail.wars, fadeYear, earlier: this.under }, land)
    }
    return this.map
  }

  /* The watched world's map, when `place` is it. */
  mapOf(place: WorldPlace): WorldMap | null {
    return sameWorld(place, this.mapPlace) ? this.map : null
  }

  detailOf(place: WorldPlace): WorldDetail | null {
    return this.watch.detailOf(place.sysId, place.slot)
  }

  /* The last look-back answer for a world record, by its id (the page keeps a few, one per record). */
  snapshotsOf(rec: number): WorldSnapshots | null {
    this.asks.pump()
    return this.d.client.worlds.snapshotsOf(rec)
  }

  /* Asks the worker for a record's snapshots: one ask goes out at a time, as the worker holds one request at a time. */
  lookBack(rec: number): void {
    this.asks.ask(rec)
  }

  /* The land of a key (a past picture's own), at most one slice a frame; null until it is built. */
  landOfKey(key: LandKey): Land | null {
    return this.lands.landOfKey(key, this.ticks)
  }

  planetOf(row: WorldRow): HomePlanet | null {
    return this.d.planetOf?.(row) ?? null
  }

  get currentView(): WorldView {
    return this.view
  }

  setView(view: WorldView): void {
    this.view = view
    this.picked = true
    this.source = null
  }

  /* The paint for a world, when it is the one with a map and its view is not Natural (with `quiet`, a Natural view that has a war's marks too). */
  paintFor(place: WorldPlace | null, quiet = false): WorldPaintSource | undefined {
    const map = this.map
    const war = this.warLook
    if (map === null || !sameWorld(place, this.mapPlace) || (this.view === 'natural' && !(quiet && hasWarMarks(war)))) {
      return undefined
    }
    const flash = map.warList.length > 0 && this.flash
    const key = worldPaintKey(map, this.view, flash) * 1048576 + war.key
    if (this.source === null || this.source.key !== key) {
      this.source = { map, view: this.view, flash, key, war, owners: this.wars.ownersOf(map, war), traffic: this.traffic }
    }
    return this.source
  }

  readonly closeWorld = (starId: number, slot: number): WorldPaintSource | undefined => (this.map === null ? undefined : this.paintFor(this.d.placeOf(starId, slot), true))

  /* The card's row for a home world: the view picker, the counts and a war's two colours; null for any other world. */
  cardFor(place: WorldPlace | null): HomeWorldCard | null {
    const row = place === null ? null : this.watch.rowOf(place.sysId, place.slot)
    if (row === null) {
      return null
    }
    const map = sameWorld(place, this.mapPlace) ? this.map : null
    const war = map === null ? null : warColours(map)
    const ruins = map?.ruins ?? ruinsOfRow(row, this.civYear)
    const empty = row.countries === 0 && row.cities === 0 && ruins === 0
    return {
      view: this.view,
      ready: map !== null,
      pick: (view) => this.setView(view),
      views: VIEWS,
      countries: map?.alive ?? row.countries,
      cities: map?.living ?? row.cities,
      ruins,
      wars: map?.warList.length ?? row.wars,
      war,
      ended: row.ended >= 0,
      note: empty ? emptyNote(row, civName(this.d.seed, row.civ), this.d.lives?.(row.civ) === true) : null,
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
    const map = sameWorld(place, this.mapPlace) ? this.map : null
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

  /* Dev: what the views hold now, with the war marks and the regions on a live war's front (LB-133). */
  readout(): { target: WorldPlace | null; view: WorldView; map: { civ: number; version: number; countries: number; towns: number; wars: number; mode: number } | null; cost: typeof WORLD_PAINT_COST; war: { marks: Omit<WarMark, 'cell'>[]; sweeps: number; flashes: number; fronts: number[] }; traffic: { era: number; links: number; air: number; orbit: number; total: number; drawn: number; angle: number; ms: number; max: number; draws: number } } {
    const m = this.map
    const war = this.warLook
    const fronts = m === null ? [] : [...new Set(m.warList.flatMap((w) => pairFront(m, w.a, w.b)))]
    return { target: this.watch.watched, view: this.view, map: m === null ? null : { civ: m.civ, version: m.version, countries: m.alive, towns: m.living, wars: m.warList.length, mode: m.land.mode }, cost: WORLD_PAINT_COST, war: { marks: war.marks.map(({ cell: _cell, ...rest }) => rest), sweeps: war.sweeps.length, flashes: war.flashes.length, fronts }, traffic: this.trafficReadout() }
  }

  private trafficReadout(): ReturnType<WorldViews['readout']>['traffic'] {
    const p = this.traffic.plan
    const c = this.traffic.cost
    return { era: p.era, links: p.links.length, air: p.air.length, orbit: p.orbit?.marks ?? 0, total: p.total, drawn: c.marks, angle: this.traffic.angle, ms: c.draws > 0 ? c.ms / c.draws : 0, max: c.max, draws: c.draws }
  }
}

function warColours(map: WorldMap): [string, string] | null {
  const w = map.warList[0]
  return w === undefined ? null : (warSides(w).map((side) => countryHex(map.colour[side & 255])) as [string, string])
}

/* What a world with nothing on its map says. An ended record whose people live on elsewhere says where they rose (the seat moved off a lost world); one whose people ended says so, and says its history only is kept once it was cut down. */
export function emptyNote(row: Pick<WorldRow, 'ended' | 'bits' | 'stage'>, people: string, lives: boolean): string {
  if (row.ended >= 0) {
    if (lives) {
      return `Where the ${people} rose: they live on elsewhere`
    }
    return isCompact(row) ? 'Its people are long gone: only their history is kept' : 'Its people are gone'
  }
  return row.stage === STAGE.rising ? 'Its peoples still wander: no countries yet' : 'No countries or cities on its map yet'
}

type ViewsLookup = Pick<WorldLookup, 'systemIdOfBody' | 'slotAt' | 'worldStateOf' | 'hostLookOf'>

/* A home world's planet as the card's portrait draws it, from the latest frame (null while its host is not in it). */
function homePlanetOf(seed: number, frame: FrameData | null, lookup: ViewsLookup, row: WorldRow): HomePlanet | null {
  const at = frame === null ? -1 : indexOfId(frame.id, frame.count, row.host)
  const spec = frame === null || at < 0 ? undefined : lookup.slotAt(frame, at, row.slot).planet
  if (frame === null || spec === undefined) {
    return null
  }
  const state = lookup.worldStateOf(spec, frame, at)
  return { spec, cls: state.cls, starSeed: starSystemSeed(seed, row.sysId), index: row.slot, tempK: state.tempK, look: lookup.hostLookOf(frame, at, row.slot) }
}

/* The page's views, wired: watch mode's civ, the lookup's systems and the client's look back (main.ts). */
export function worldViewsFor(seed: number, client: WorldWatchSource & { readonly latest: FrameData | null; worldLookBack(rec: number): void }, civ: { readonly watching: { readonly watched: number } | null; readonly hold: { readonly lookedCiv: number } | null; readonly layer: { readonly book: { readonly civs: ReadonlyMap<number, TrafficCiv> }; readonly fx: { readonly clock: { readonly flow: number } } } }, lookup: ViewsLookup): WorldViews {
  return new WorldViews({
    seed,
    client,
    watchedCiv: () => civ.watching?.watched ?? -1,
    lookedCiv: () => civ.hold?.lookedCiv ?? -1,
    placeOf: (starId, slot) => ({ sysId: lookup.systemIdOfBody(starId), slot }),
    lookBack: (rec) => client.worldLookBack(rec),
    planetOf: (row) => homePlanetOf(seed, client.latest, lookup, row),
    civYear: () => client.latest?.worldYear ?? 0,
    lives: (c) => civ.layer.book.civs.has(c),
    flow: () => civ.layer.fx.clock.flow,
    people: (c) => civ.layer.book.civs.get(c),
  })
}
