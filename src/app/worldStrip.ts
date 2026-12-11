import { WORLD_LOG_COLUMNS } from '../features/worlds/frame'
import { STAGE } from '../systems/civ/config'
import { LOG, SNAP } from '../systems/world/config'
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
import { iconUrl } from '../ui/civIcons'
import { LookBackPanel, type LookBackView } from '../ui/lookBackPanel'
import type { TipLayer } from '../ui/tooltip'
import type { StripAxis, StripView } from '../ui/watchStrip'
import type { LaneIcon } from '../ui/watchWorldLane'
import { eraIconUrl, eraName, worldEventUrl } from '../ui/worldIcons'
import { chronicleOf, moreText, thinChronicle, type ChronicleItem, type ChronicleNames } from './worldChronicle'
import type { WorldDetail, WorldSnapshots } from '../worker/worldTables'
import type { WorldPlace, WorldRow, WorldWatch } from './worldWatch'

/* The watch strip's home world (LB-124 W4b): while the civ watched lives on the world the page watches, its log becomes the strip's world lane, and its snapshots let a stage block or a lane picture look back at the world as it stood (a small window with a past globe). The snapshots are asked for when watching starts, when the world's era or stage moves, every few seconds while watching, and on each look; the answer comes on a later frame, so a look opens once it is there. Nothing here touches the sim's state or the camera. */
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
  readonly snapshots: WorldSnapshots | null
  mapOf(place: WorldPlace): WorldMap | null
  detailOf(place: WorldPlace): WorldDetail | null
  lookBack(civ: number): void
  planetOf(row: WorldRow): HomePlanet | null
  /* The land of a key, built a slice a frame; null until it is built (a snapshot's own land). */
  landOfKey(key: LandKey): Land | null
}

export interface WorldStripDeps {
  seed: number
  port: WorldStripPort
  /* The HUD root the look back window floats in, and the strip it sits on. */
  parent: HTMLElement
  strip: HTMLElement
  tips: TipLayer
  born(civ: number): number
  now(): number
}

const ASK_EVERY_MS = 5000
/* A look waits this long for the answer to its own ask, then takes the last snapshots already here, and gives up at WAIT_MS. */
const STALE_OK_MS = 500
const WAIT_MS = 2000
const ROOM_PX = 20
const LOOK_LIGHT = { x: -0.45, y: -0.3 }
const SNAP_WORD: Readonly<Record<number, string>> = { [SNAP.key]: 'A look', [SNAP.fall]: 'The Fall', [SNAP.end]: 'The end', [SNAP.land]: 'The land changed' }

/* Years after their minds, short: 2,130 yr, 21 kyr, 2.1 Myr. */
export function sinceText(years: number): string {
  const y = Math.max(0, years)
  if (y < 10_000) {
    return `${Math.round(y).toLocaleString('en-US')} yr`
  }
  if (y < 1e6) {
    return `${Number((y / 1e3).toPrecision(y < 1e5 ? 2 : 3))} kyr`
  }
  return y < 1e9 ? `${Number((y / 1e6).toPrecision(2))} Myr` : `${Number((y / 1e9).toPrecision(2))} Gyr`
}

/* The year to a place on the strip: inside the stage block whose years hold it (a stage the strip cannot date takes its start from the world's own log), null before the first. */
/* A look's years: from and to, or from and how long when both round to the same words. */
export function bandText(from: number, to: number): string {
  if (to <= from) {
    return sinceText(from)
  }
  const a = sinceText(from)
  const b = sinceText(to)
  return a === b ? `${a} +${sinceText(to - from)}` : `${a} – ${b}`
}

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
  private epoch = 0
  private asked = ''
  private askedAt = Number.NEGATIVE_INFINITY
  private items: { log: Float64Array | null; list: ChronicleItem[] } = { log: null, list: [] }
  private placed = new Map<string, ChronicleItem>()
  private snaps: readonly Snapshot[] = []
  private shown = -1
  private want: { pick(snaps: readonly Snapshot[]): number; anchor: HTMLElement; from: WorldSnapshots | null; until: number } | null = null
  /* A look whose land is still being built: asked for again each frame, with the anchor it opens at. */
  private landWait: { index: number; anchor: HTMLElement | null; until: number } | null = null
  private past: { snap: Snapshot; source: WorldPaintSource; planet: HomePlanet; face: PastFacing } | null = null

  constructor(private readonly d: WorldStripDeps) {
    this.panel = new LookBackPanel(d.parent, d.strip, d.tips, {
      chip: (key) => this.showAt(Number(key)),
      step: (dir) => this.showAt(Math.max(0, Math.min(this.snaps.length - 1, this.shown + dir))),
      closed: () => {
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
      this.panel.close()
      this.landWait = null
      this.asked = ''
    }
    const home = this.home(civ)
    if (home === null || view.axis === undefined) {
      view.lane = null
      return
    }
    this.ask(civ, home.row)
    const snaps = this.d.port.snapshots
    this.snaps = snaps !== null && snaps.civ === civ ? snaps.snaps : []
    const stages = new Set(this.snaps.map((s) => s.stage))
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
    const placed = thinChronicle(this.items.list, leftOf, width, ROOM_PX * scale)
    this.placed = new Map(placed.map((p) => [p.item.key, p.item]))
    view.lane = placed.map((p): LaneIcon => ({ key: p.item.key, icon: worldEventUrl(p.item.icon), tip: `${p.item.text} · ${this.when(p.item.year)}${moreText(p.more)}`, left: p.left, rank: p.item.rank }))
  }

  /* When, in their own history: years after the first farms on their world. */
  private when(year: number): string {
    return `${sinceText(year - this.epoch)} after the first farms`
  }

  private ask(civ: number, row: WorldRow): void {
    const key = `${civ}|${row.era}|${row.stage}`
    const at = this.d.now()
    if (key !== this.asked || at - this.askedAt >= ASK_EVERY_MS) {
      this.asked = key
      this.askedAt = at
      this.d.port.lookBack(civ)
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

  private request(anchor: HTMLElement, pick: (snaps: readonly Snapshot[]) => number): void {
    if (this.civ < 0) {
      return
    }
    this.d.port.lookBack(this.civ)
    this.askedAt = this.d.now()
    this.want = { pick, anchor, from: this.d.port.snapshots, until: this.d.now() + WAIT_MS }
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
    const map = pastWorldMap(past, home.map, land)
    this.past = { snap, planet, source: { map, view: 'countries', flash: false, key: map.version }, face: pastFacing(map) }
    const e = this.epoch
    const next = this.snaps[index + 1]?.year ?? home.row.year
    const counts = pastCounts(past)
    const view: LookBackView = {
      eraIcon: eraIconUrl(snap.era),
      eraTip: `${eraName(snap.era)}${snap.kind === SNAP.era ? '' : ` · ${SNAP_WORD[snap.kind] ?? ''}`}`,
      band: bandText(snap.year - e, next - e),
      bandTip: next > snap.year ? `From ${sinceText(snap.year - e)} to ${sinceText(next - e)} after the first farms` : this.when(snap.year),
      ...counts,
      chips: this.snaps.map((s, i) => ({ key: String(i), icon: s.kind === SNAP.key ? '' : s.kind === SNAP.fall ? worldEventUrl('fall') : s.kind === SNAP.end ? iconUrl('ended') : s.kind === SNAP.land ? worldEventUrl('land') : eraIconUrl(s.era), tip: `${s.kind === SNAP.era ? eraName(s.era) : (SNAP_WORD[s.kind] ?? '')} · ${this.when(s.year)}`, on: i === index })),
    }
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
      const snaps = this.d.port.snapshots
      const mine = snaps !== null && snaps.civ === this.civ
      if (mine && (snaps !== want.from || at >= want.until - WAIT_MS + STALE_OK_MS)) {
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

  close(): void {
    this.want = null
    this.landWait = null
    this.panel.close()
    this.civ = -1
  }
}
