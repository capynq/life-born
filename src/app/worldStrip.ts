import { WORLD_LOG_COLUMNS } from '../features/worlds/frame'
import { civName } from '../names/civNames'
import { STAGE } from '../systems/civ/config'
import { LOG } from '../systems/world/config'
import { unpack } from '../systems/world/snapshot'
import type { Snapshot } from '../systems/world/types'
import type { WorldPaintSource } from '../render/worldGlobe'
import { cityName } from '../systems/world/names'
import type { WorldMap } from '../render/worldMap'
import { countryNameOf } from '../render/worldMap'
import { pastCounts, pastFacing, pastSpin, pastWorldMap, type PastFacing } from '../render/worldPast'
import type { LandKey } from '../features/worlds/types'
import type { Land } from '../systems/world/land'
import { pastLandOf } from './worldPastLand'
import type { PlanetClass, PlanetSpec } from '../systems/types'
import type { PlanetLook } from '../surface/look'
import { LookBackPanel } from '../ui/lookBackPanel'
import type { TipLayer } from '../ui/tooltip'
import type { StripAxis, StripView } from '../ui/lifeLine.types'
import type { LaneIcon } from '../ui/watchWorldLane'
import { worldEventUrl } from '../ui/worldIcons'
import { chainBefore, type ChainLink } from './worldChain'
import { RETURNED_COPY } from './worldChain.constants'
import { chronicleOf, moreText, thinChronicle, type ChronicleItem, type ChronicleNames } from './worldChronicle'
import { earlierOf, pastNow, EARLIER_MAX } from './worldEarlier'
import { liveWarOf } from './worldLiveWar'
import { lookViewOf } from './worldLookView'
import { bandText, sinceText } from './worldTimeText'
import type { WorldDetail, WorldSnapshots } from '../worker/worldTables'
import type { WarLook } from '../render/worldWar'
import { LANE_ROOM, LIVE_WAR_KEY } from './worldStrip.constants'
import type { WorldPlace, WorldRow, WorldWatch } from './worldWatch'

export { bandText, sinceText }

/* The life line's home world (LB-124 W4b): while the civ watched lives on the world the page watches, its log becomes the strip's world lane, and its snapshots let a stage block or a lane picture look back at the world as it stood (a small window with a past globe). The snapshots are asked for when watching starts, when the world's era or stage moves, every few seconds while watching, and on each look; the answer comes on a later frame, so a look opens once it is there. Nothing here touches the sim's state or the camera. */
export interface HomePlanet {
  spec: PlanetSpec
  cls: PlanetClass
  starSeed: number
  index: number
  tempK: number
  look?: PlanetLook
}

/* What it reads from the home world views (WorldViews). */
export interface WorldStripPort {
  readonly watch: WorldWatch
  /* The last look-back answer for a world record, and an ask for one, by record id (a civ's first record has its civ id). */
  snapshotsOf(rec: number): WorldSnapshots | null
  mapOf(place: WorldPlace): WorldMap | null
  detailOf(place: WorldPlace): WorldDetail | null
  lookBack(rec: number): void
  planetOf(row: WorldRow): HomePlanet | null
  /* The land of a key, built a slice a frame; null until it is built (a snapshot's own land). */
  landOfKey(key: LandKey): Land | null
  /* The watched world's war marks, and a turn of its globe to a region (LB-133). */
  readonly war?: WarLook
  face?(region: number): void
}

export interface WorldStripDeps {
  seed: number
  port: WorldStripPort
  /* The HUD root the look back window floats in, and the strip it sits on. */
  parent: HTMLElement
  strip: HTMLElement
  tips: TipLayer
  born(civ: number): number
  /* Whether a civ still lives among the stars (the page's civ rows). */
  lives?(civ: number): boolean
  now(): number
  /* An earlier people's shield, grey only when that people is gone (one that lives on elsewhere keeps its colours). */
  emblem(civ: number): string
}

const ASK_EVERY_MS = 5000
/* A look waits this long for the answer to its own ask, then takes the last snapshots already here, and gives up at WAIT_MS. */
const STALE_OK_MS = 500
const WAIT_MS = 2000
const LOOK_LIGHT = { x: -0.45, y: -0.3 }
const RETRY_MS = 2000

/* The year to a place on the strip: inside the stage block whose years hold it (a stage the strip cannot date takes its start from the world's own log), null before the first. */
export function laneLeftOf(axis: readonly StripAxis[], stageYears: ReadonlyMap<number, number>): (year: number) => number | null {
  const from = axis.map((a) => (Number.isFinite(a.from) ? a.from : (stageYears.get(a.stage) ?? Number.NaN)))
  const to = axis.map((a, k) => (Number.isFinite(a.to) ? a.to : (from[k + 1] ?? Number.NaN)))
  return (year) => {
    let k = -1
    for (let i = 0; i < axis.length; i++) {
      if (Number.isFinite(from[i]) && from[i] <= year) {
        k = i
      }
    }
    if (k < 0) {
      return null
    }
    const span = to[k] - from[k]
    const u = Number.isFinite(span) && span > 0 ? Math.min(1, Math.max(0, (year - from[k]) / span)) : 0.5
    return axis[k].left + u * (axis[k].right - axis[k].left)
  }
}

/* A picture's middle, so that it stays whole inside the row. */
function keptIn(left: number | null, width: number, scale: number): number | null {
  const edge = (LANE_ROOM.edge * scale) / Math.max(1, width)
  return left === null ? null : Math.min(1 - edge, Math.max(edge, left))
}

function stageYearsOf(log: Float64Array): Map<number, number> {
  const out = new Map<number, number>()
  for (let o = 0; o + WORLD_LOG_COLUMNS <= log.length; o += WORLD_LOG_COLUMNS) {
    if (log[o + 1] === LOG.stage && !out.has(log[o + 2])) {
      out.set(log[o + 2], log[o])
    }
  }
  return out
}

function namesOf(map: WorldMap): ChronicleNames {
  const byId = new Map(map.cities.map((c) => [c.id, c]))
  return {
    country: (id) => countryNameOf(map, id),
    city: (id) => {
      const c = byId.get(id)
      return c === undefined ? '' : cityName(map.seed, map.civ, c)
    },
    cityAt: (region) => {
      const c = map.cities.find((k) => k.region === region && k.diedAt < 0) ?? map.cities.find((k) => k.region === region)
      return c === undefined ? '' : cityName(map.seed, map.civ, c)
    },
  }
}

export class WorldStrip {
  readonly panel: LookBackPanel
  private civ = -1
  /* The watched civ's record on its home world now (its head record's id), -1 for none. */
  private rec = -1
  /* The record whose snapshots the look shows: an earlier record's while one is opened, else the watched civ's own (-1). */
  private lookRec = -1
  private links: readonly ChainLink[] = []
  private readonly earlierAsked = new Map<number, { stamp: string; at: number }>()
  private epoch = 0
  private asked = ''
  private askedAt = Number.NEGATIVE_INFINITY
  private items: { log: Float64Array | null; list: ChronicleItem[] } = { log: null, list: [] }
  private placed = new Map<string, ChronicleItem>()
  private snaps: readonly Snapshot[] = []
  private shown = -1
  private want: { rec: number; pick(snaps: readonly Snapshot[]): number; anchor: HTMLElement; from: WorldSnapshots | null; until: number } | null = null
  /* A look whose land is still being built: asked for again each frame, with the anchor it opens at. */
  private landWait: { index: number; anchor: HTMLElement | null; until: number } | null = null
  private past: { snap: Snapshot; source: WorldPaintSource; planet: HomePlanet; face: PastFacing } | null = null
  private warRegion = -1

  constructor(private readonly d: WorldStripDeps) {
    this.panel = new LookBackPanel(d.parent, d.strip, d.tips, {
      chip: (key) => this.showAt(Number(key)),
      step: (dir) => this.showAt(Math.max(0, Math.min(this.snaps.length - 1, this.shown + dir))),
      closed: () => {
        this.lookRec = -1
        this.past = null
        this.landWait = null
        this.shown = -1
      },
    })
  }

  private home(civ: number): { place: WorldPlace; row: WorldRow; map: WorldMap; detail: WorldDetail } | null {
    const port = this.d.port
    const place = port.watch.homeOfCiv(civ)
    const watched = port.watch.watched
    if (place === null || watched === null || place.sysId !== watched.sysId || place.slot !== watched.slot) {
      return null
    }
    const row = port.watch.rowOf(place.sysId, place.slot)
    const map = port.mapOf(place)
    const detail = port.detailOf(place)
    return row === null || map === null || detail === null || row.civ !== civ ? null : { place, row, map, detail }
  }

  /* Each strip render: the world lane and which stage blocks can look back. `width` is the track's width in CSS pixels and `scale` the UI scale. */
  decorate(view: StripView, civ: number, width: number, scale: number): void {
    if (civ !== this.civ) {
      this.civ = civ
      this.rec = -1
      this.panel.close()
      this.landWait = null
      this.asked = ''
      this.earlierAsked.clear()
    }
    const home = this.home(civ)
    if (home === null || view.axis === undefined) {
      view.lane = null
      view.earlier = null
      return
    }
    if (home.row.rec !== this.rec) {
      this.rec = home.row.rec
      this.panel.close()
      this.asked = ''
    }
    this.ask(home.row)
    const own = this.snapsOf(this.rec)
    this.snaps = this.lookRec < 0 ? own : this.snapsOf(this.lookRec)
    view.earlier = this.earlierView(civ)
    const stages = new Set(own.map((s) => s.stage))
    for (const seg of view.segments) {
      seg.look = stages.has(seg.stage)
    }
    const log = home.detail.log
    if (this.items.log !== log) {
      this.items = { log, list: chronicleOf(log, namesOf(home.map), home.detail.countries) }
    }
    const stageYears = stageYearsOf(log)
    const farms = view.axis.find((a) => a.stage === STAGE.settled)?.from
    this.epoch = farms !== undefined && Number.isFinite(farms) ? farms : (stageYears.get(STAGE.settled) ?? this.d.born(civ))
    const leftOf = laneLeftOf(view.axis, stageYears)
    const war = liveWarOf(home.map, this.d.port.war?.marks ?? [], view.now)
    const placed = thinChronicle(this.items.list, (year) => keptIn(leftOf(year), width, scale), width, LANE_ROOM.gap * scale, war === null ? null : keptIn(view.now + (LANE_ROOM.war * scale) / width, width, scale))
    this.placed = new Map(placed.map((p) => [p.item.key, p.item]))
    view.lane = placed.map((p): LaneIcon => ({ key: p.item.key, icon: worldEventUrl(p.item.icon), tip: `${p.item.text} · ${this.when(p.item.year)}${moreText(p.more)}`, left: p.left, rank: p.item.rank }))
    this.warRegion = war?.region ?? -1
    if (war !== null) {
      view.lane.push(war.icon)
    }
  }

  /* When, in their own history: years after the first farms on their world. */
  private when(year: number): string {
    return `${sinceText(year - this.epoch)} after the first farms`
  }

  private snapsOf(rec: number): readonly Snapshot[] {
    return this.d.port.snapshotsOf(rec)?.snaps ?? []
  }

  /* The peoples before this one on its world (the chain, oldest first): each asked once for its book, and asked again when its record's tick or cut-down state moved or no answer came. */
  private earlierView(civ: number): ReturnType<typeof earlierOf> {
    const { port, seed } = this.d
    this.links = chainBefore(port.watch.rows, this.rec, { name: (c) => civName(seed, c), born: this.d.born, lives: this.d.lives })
    const at = this.d.now()
    for (const link of this.links.slice(-EARLIER_MAX)) {
      const asked = this.earlierAsked.get(link.rec)
      if (asked === undefined || asked.stamp !== link.stamp || (port.snapshotsOf(link.rec) === null && at - asked.at >= RETRY_MS)) {
        this.earlierAsked.set(link.rec, { stamp: link.stamp, at })
        port.lookBack(link.rec)
      }
    }
    const peoples = earlierOf(this.links, (c) => port.snapshotsOf(c)?.snaps ?? null, civName(seed, civ))
    for (const p of peoples) {
      p.emblem = this.d.emblem(p.civ)
    }
    return peoples
  }

  private ask(row: WorldRow): void {
    const key = `${row.rec}|${row.era}|${row.stage}`
    const at = this.d.now()
    if (key !== this.asked || at - this.askedAt >= ASK_EVERY_MS) {
      this.asked = key
      this.askedAt = at
      this.d.port.lookBack(row.rec)
    }
  }

  /* A stage block's click: the last picture of that stage. */
  openStage(stage: number, anchor: HTMLElement): void {
    this.request(anchor, (snaps) => {
      let last = -1
      snaps.forEach((s, i) => {
        if (s.stage === stage) {
          last = i
        }
      })
      return last
    })
  }

  /* A lane picture's click: the picture nearest its year. */
  openYear(key: string, anchor: HTMLElement): void {
    if (key === LIVE_WAR_KEY) {
      this.d.port.face?.(this.warRegion)
      return
    }
    const item = this.placed.get(key)
    if (item === undefined) {
      return
    }
    this.request(anchor, (snaps) => {
      let best = -1
      for (let i = 0; i < snaps.length; i++) {
        if (best < 0 || Math.abs(snaps[i].year - item.year) <= Math.abs(snaps[best].year - item.year)) {
          best = i
        }
      }
      return best
    })
  }

  /* An earlier record's era picture's click: that record's own snapshot, asked for again only when the page has none. */
  openEarlier(rec: number, index: number, anchor: HTMLElement): void {
    this.lookAt(rec, anchor, () => index, this.d.port.snapshotsOf(rec) === null)
  }

  private request(anchor: HTMLElement, pick: (snaps: readonly Snapshot[]) => number): void {
    if (this.civ >= 0 && this.rec >= 0) {
      this.lookAt(this.rec, anchor, pick, true)
    }
  }

  private lookAt(rec: number, anchor: HTMLElement, pick: (snaps: readonly Snapshot[]) => number, fresh: boolean): void {
    if (this.civ < 0) {
      return
    }
    this.lookRec = rec === this.rec ? -1 : rec
    if (fresh) {
      this.d.port.lookBack(rec)
    }
    this.askedAt = this.d.now()
    this.want = { rec, pick, anchor, from: fresh ? this.d.port.snapshotsOf(rec) : null, until: this.d.now() + WAIT_MS }
    this.tick()
  }

  private showAt(index: number, anchor: HTMLElement | null = this.want?.anchor ?? null): void {
    const snap = this.snaps[index]
    const home = this.home(this.civ)
    if (snap === undefined || home === null) {
      return
    }
    const planet = this.d.port.planetOf(home.row)
    if (planet === null) {
      return
    }
    const land = pastLandOf(this.d.seed, this.d.port, snap, home.row, home.map.land)
    if (land === null) {
      this.landWait = { index, anchor, until: this.landWait?.index === index ? this.landWait.until : this.d.now() + WAIT_MS }
      return
    }
    this.landWait = null
    this.shown = index
    const past = unpack(snap)
    const subject = this.lookRec < 0 ? this.rec : this.lookRec
    const link = this.links.find((l) => l.rec === subject)
    const people = link?.civ ?? this.civ
    const map = pastWorldMap(past, pastNow(home.map, people, this.d.port.snapshotsOf(subject)?.looks ?? []), land)
    this.past = { snap, planet, source: { map, view: 'countries', flash: false, key: map.version }, face: pastFacing(map) }
    const earlier = this.lookRec >= 0
    const founded = link !== undefined && Number.isFinite(link.founded) ? link.founded : (this.snaps[0]?.year ?? 0)
    const view = lookViewOf({
      snaps: this.snaps,
      index,
      until: earlier ? (link !== undefined && link.ended >= snap.year ? link.ended : snap.year) : (this.snaps[index + 1]?.year ?? home.row.year),
      epoch: earlier ? founded : this.epoch,
      after: earlier ? 'after their minds' : 'after the first farms',
      counts: pastCounts(past),
      who: earlier ? (link?.name ?? civName(this.d.seed, people)) : '',
      whoEmblem: earlier ? this.d.emblem(people) : '',
      whoTip: earlier ? whoTipOf(link, link?.name ?? civName(this.d.seed, people)) : '',
      away: earlier ? link?.away === true || link?.returned === true : home.row.ended >= 0 && this.d.lives?.(people) === true,
    })
    if (this.panel.isOpen) {
      this.panel.show(view)
    } else if (anchor !== null) {
      this.panel.open(anchor, view)
    }
  }

  /* Each frame while watching: opens a look once its snapshots came, and turns the past globe. */
  tick(): void {
    const at = this.d.now()
    const waiting = this.landWait
    if (waiting !== null) {
      if (at < waiting.until) {
        this.showAt(waiting.index, waiting.anchor)
      } else {
        this.landWait = null
      }
    }
    const want = this.want
    if (want !== null) {
      const snaps = this.d.port.snapshotsOf(want.rec)
      if (snaps !== null && (snaps !== want.from || at >= want.until - WAIT_MS + STALE_OK_MS)) {
        this.snaps = snaps.snaps
        const index = want.pick(this.snaps)
        if (index >= 0) {
          this.showAt(index)
        }
        this.want = null
      } else if (at >= want.until) {
        this.want = null
      }
    }
    const past = this.past
    if (past !== null && this.panel.isOpen) {
      const p = past.planet
      this.panel.portrait.show(p.spec, p.cls, p.starSeed, p.index, p.tempK, p.look)
      this.panel.portrait.setWorld(past.source)
      this.panel.portrait.spin = pastSpin(past.face, at)
      this.panel.portrait.frame(0, LOOK_LIGHT, at)
    }
  }

  /* The window alone: the life line gave way to another side of the card. */
  shut(): void {
    this.want = null
    this.panel.close()
  }

  close(): void {
    this.want = null
    this.landWait = null
    this.panel.close()
    this.civ = -1
    this.rec = -1
    this.lookRec = -1
  }
}

function whoTipOf(link: ChainLink | undefined, name: string): string {
  return link?.returned === true ? RETURNED_COPY.whoTip(name) : `The ${name} ${link?.away === true ? 'rose on this world and live on elsewhere' : 'lived on this world before'}`
}
