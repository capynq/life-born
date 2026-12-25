import type { SimEvent } from '../engine/events'
import { ART_SCALE } from '../config'
import { CIV_FLAG } from '../features/civs/frame'
import { civName } from '../names/civNames'
import { STAGE } from '../systems/civ/config'
import { ENDED_HEX, hueHex } from '../render/civInk'
import { CivBanners, placeBanners, type BannerItem, type Box } from '../ui/civBanners'
import { iconUrl, type CivIcon } from '../ui/civIcons'
import { trimmedIcon } from '../ui/trimmedIcon'
import { CivRail, type RailRowView, type RailWorldView } from '../ui/civRail'
import { civTipText, countTip, homeWorldTip } from '../ui/railText'
import { eraIconUrl, eraName } from '../ui/worldIcons'
import { ShareBar, type ShareView } from '../ui/shareBar'
import type { TipLayer } from '../ui/tooltip'
import { LABEL_BOX_PX, type GalaxyLabel } from '../galaxies/labels'
import type { Galaxy } from '../galaxies/trackerTypes'
import type { FocusTarget } from '../ui/feedTypes'
import type { KeyValueStorage } from '../ui/onboarding'
import type { FrameData } from '../worker/protocol'
import type { CivLayer, CivAnchor, WorldLabel } from './civLayer'
import { crownBox } from './civMap'
import { SystemTags, type TagSizes } from './systemTags'
import { worksDiscs } from '../render/sceneWorks'
import type { SceneTags } from '../render/systemTag'
import type { NameTag } from '../ui/systemLabels'
import { TagRuler } from '../ui/tagRuler'
import type { CivShields } from './civShields'
import { CivRoster, STAGE_LOOK, STATUS_LOOK, type RosterRow } from './civRoster'
import { galaxyShares, shareViewOf } from './civShare'
import { dangerOf } from './people/view/peopleDanger'
import { RailWorlds } from './railWorlds'
import { ruinShown } from '../systems/world/ruins'
import type { WorldRow } from './worldWatch'
import { RULES, type Bands } from './zoomLadder'
import { rungInputOf, rungOf } from './civRung'
import { galaxyRowsOf } from '../features/galaxyRecords/frame'

/* The page's civ presence (LB-124): the roster rail, the map banners and the civilisations view flag. It owns the view flag and the rail's open state (kept in its own storage key, like the help groups); a pick goes through `focus`, the same jump the question card and the Story use (FeedFocus: SelectionControl selects, CameraControl flies), so it adds no pose or follow writer. */

export interface CivPresenceDeps {
  seed: number
  ui: HTMLElement
  layer: CivLayer
  /* The page's one maker of shields, shared with the card's portraits so a people's charge is picked once. */
  shields: CivShields
  storage: KeyValueStorage
  focus(target: FocusTarget): void
  /* A jump from the rail, J or the card's other civs opens the card there on Civilisation. */
  civTab?(sysId: number, planet: number | null): void
  /* The rail's Watch button (LB-124 watch), and which civ is watched now (-1 for none). */
  watch?(civ: number): void
  watching?(): number
  /* Whose people the open card shows at this tick (-1 for none), and the question a civ waits on ('' for none). */
  shown?(at: number): number
  askOf?(civ: number): string
}

export const CIV_RAIL_KEY = 'lifeborn.civRail'
const RAIL_EVERY_MS = 250
const BOX_EVERY_MS = 500
const MAX_FAR = 12
const MAX_NEAR = 16
const SMALL_UNDER = 3
/* A capital's banner takes its place before a home world's, and that before a colony's. */
const WORLD_SIZE: Record<WorldLabel['role'], number> = { capital: 3, home: 2, colony: 1 }
/* The map's share strip under a galaxy's label: its size in CSS pixels, and how long it stays after the pointer leaves the label. */
const STRIP_W = 132
const STRIP_H = 14
const STRIP_HOLD_S = 0.6
const SHARE_MEMO = 8
const PANEL_SELECTOR = ':scope > .panel, .rail-plate.is-held, .civ-news, :scope > .controls, :scope > .crumb-row > .breadcrumb, :scope > .codex-dock'

interface Place {
  x: number
  y: number
  time: number
  sys: number
}

export class CivPresence {
  readonly roster: CivRoster
  readonly rail: CivRail
  readonly banners: CivBanners
  /* The share strip on the map (civilisations view, the hovered or selected galaxy). */
  readonly mapShare: ShareBar
  view = false
  private stripUid: number | null = null
  private stripUntil = 0
  private stripHover = false
  private stripPos = ''
  private readonly shareMemo = new Map<ReadonlySet<number>, { key: string; view: ShareView | null }>()
  private lastPicked = -1
  private railAt = 0
  private boxAt = 0
  private uiBoxes: Box[] = []
  private readonly tags = new SystemTags()
  private readonly ruler: TagRuler
  private readonly sizes: TagSizes = { name: (text) => this.ruler.nameSize(text), banner: (item) => this.ruler.bannerSize(item) }
  private lastNews = ''
  private readonly places = new Map<number, Place>()
  private placesRev = -1
  private frame: FrameData | null = null
  private worldRows: (() => readonly WorldRow[]) | null = null
  private readonly railWorlds = new RailWorlds()

  constructor(private readonly d: CivPresenceDeps) {
    this.roster = new CivRoster(d.seed)
    this.banners = new CivBanners(d.ui, (civ) => this.pick(civ))
    this.ruler = new TagRuler(d.ui, this.banners)
    this.rail = new CivRail(d.ui, { pick: (civ) => this.pick(civ), next: () => this.next(this.frame), watch: (civ) => d.watch?.(civ), toggleView: () => this.toggleView(), collapsed: (open) => d.storage.set(CIV_RAIL_KEY, open ? 'open' : 'closed') }, d.storage.get(CIV_RAIL_KEY) !== 'closed')
    this.mapShare = new ShareBar('share-map', null, (civ) => this.pick(civ))
    this.mapShare.root.addEventListener('pointerenter', () => { this.stripHover = true })
    this.mapShare.root.addEventListener('pointerleave', () => { this.stripHover = false })
    d.ui.append(this.mapShare.root)
    const hud = d.ui.querySelector<HTMLElement>('.panel.hud')
    if (hud !== null) {
      this.rail.below(hud)
    }
  }

  /* The civ last picked on the rail, by J or from the card (-1 for none). */
  get picked(): number {
    return this.lastPicked
  }

  /* The biggest live civ, or -1. */
  biggest(): number {
    return this.roster.rows(this.d.layer.book, 0).find((r) => !r.ended)?.civ ?? -1
  }

  /* Off until a civilisation exists. */
  toggleView(): void {
    this.view = !this.view && this.d.layer.book.civs.size > 0
    this.railAt = 0
  }

  observe(frame: FrameData, at: number): void {
    const book = this.d.layer.book
    this.roster.observe(book, at, frame.worldYear)
    if (book.rev !== this.placesRev) {
      this.placesRev = book.rev
      for (const info of book.civs.values()) {
        const sys = book.capitalSysOf(info)
        const i = book.indexOfSys.get(sys)
        if (i !== undefined && i < frame.count) {
          this.places.set(info.id, { x: frame.x[i], y: frame.y[i], time: frame.time, sys })
        }
      }
    }
  }

  noteEvent(event: SimEvent, at: number): void {
    this.roster.noteEvent(event, at)
  }

  /* The jump for a civ: its capital world (the seat), else the capital star, else where it was last seen. */
  targetOf(civ: number, frame: FrameData | null): FocusTarget | null {
    const book = this.d.layer.book
    const info = book.civs.get(civ)
    const place = this.places.get(civ)
    if (info !== undefined && frame !== null) {
      const seatSys = info.seatHost >= 0 ? book.sysOfHost(info.seatHost) : -1
      const i = seatSys >= 0 ? book.indexOfSys.get(seatSys) : undefined
      if (i !== undefined && info.seatSlot >= 0) {
        return { subject: { kind: 'planet', id: seatSys, sysId: seatSys, planetIndex: info.seatSlot }, x: frame.x[i], y: frame.y[i], time: frame.time }
      }
      const sys = book.capitalSysOf(info)
      const j = book.indexOfSys.get(sys)
      if (j !== undefined) {
        return { subject: { kind: 'system', id: sys, sysId: sys }, x: frame.x[j], y: frame.y[j], time: frame.time }
      }
    }
    if (place === undefined) {
      const home = book.epitaphs.get(civ)?.homeSys
      return home === undefined ? null : { subject: { kind: 'system', id: home, sysId: home }, time: frame?.time ?? 0 }
    }
    return { subject: { kind: 'system', id: place.sys, sysId: place.sys }, x: place.x, y: place.y, time: place.time }
  }

  pick(civ: number, frame: FrameData | null = this.frame): void {
    this.lastPicked = civ
    this.railAt = 0
    const target = this.targetOf(civ, frame)
    if (target !== null) {
      const s = target.subject
      this.d.civTab?.(s.sysId ?? -1, s.kind === 'planet' ? (s.planetIndex ?? null) : null)
      this.d.focus(target)
    }
  }

  /* The next civ after the last one picked, biggest first, wrapping. */
  next(frame: FrameData | null): void {
    const rows = this.roster.rows(this.d.layer.book, 0).filter((r) => !r.ended)
    if (rows.length === 0) {
      return
    }
    const at = rows.findIndex((r) => r.civ === this.lastPicked)
    this.pick(rows[(at + 1) % rows.length].civ, frame)
  }

  /* A civ's hue as the map, the rail and the banners draw it. */
  hueOf(civ: number, ended: boolean): string {
    const hue = this.d.layer.hues.hueOf(civ)
    return ended || hue < 0 ? ENDED_HEX : hueHex(hue)
  }

  /* A civ's texture (civHues PATTERNS), carried in its emblem wherever its hue stands for it. */
  patternOf(civ: number): number {
    return this.d.layer.hues.patternOf(civ)
  }

  /* A civ's shield (CivShields), cracked and grey once `ended`; `large` the 14 x 16 one the rail and the card head show. */
  emblemOf(civ: number, ended: boolean, large = false): string {
    return this.d.shields.urlOf(civ, ended, large)
  }

  /* Tooltips for the map's share strip and the rail's world columns, once the page's tip layer exists. */
  setTips(tips: TipLayer): void {
    this.mapShare.setTips(tips)
    this.rail.setTips(tips)
  }

  /* The world rows (LB-124 W4b), once the home world views exist: the rail shows each civ's home world. */
  setWorlds(rows: () => readonly WorldRow[]): void {
    this.worldRows = rows
  }

  private worldOf(civ: number): RailWorldView | null {
    const w = this.worldRows === null ? null : this.railWorlds.of(civ, this.worldRows())
    if (w === null) {
      return null
    }
    return { eraIcon: eraIconUrl(w.era), countries: w.countries, cities: w.cities, tip: homeWorldTip(eraName(w.era), w.countries, w.cities) }
  }

  /* Who holds a galaxy, as its share bar shows it (null when no civ does); kept until the book, the star count or the hues change. */
  shareOf(members: ReadonlySet<number>, stars: number): ShareView | null {
    const { book, hues } = this.d.layer
    const key = `${book.rev}|${stars}|${hues.size}`
    const held = this.shareMemo.get(members)
    if (held !== undefined && held.key === key) {
      return held.view
    }
    if (this.shareMemo.size >= SHARE_MEMO) {
      this.shareMemo.clear()
    }
    const view = shareViewOf(galaxyShares(book, members, stars), { seed: this.d.seed, hueOf: (civ) => this.hueOf(civ, false), patternOf: (civ) => this.patternOf(civ), emblemOf: (civ) => this.emblemOf(civ, false) })
    this.shareMemo.set(members, { key, view })
    return view
  }

  /* Every tick in DrawPhase.labels, in the civilisations view only: the share strip under the label of the galaxy hovered (held a moment, and while the pointer is on the strip) or else selected. Returns its box, for the banners to keep clear of. */
  shareStrip(at: number, labels: readonly GalaxyLabel[], galaxies: readonly Galaxy[], selected: number | null, hovered: number | null): Box | null {
    if (!this.view) {
      this.mapShare.render(null)
      return null
    }
    if (hovered !== null) {
      this.stripUid = hovered
      this.stripUntil = at + STRIP_HOLD_S
    } else if (!this.stripHover && at > this.stripUntil) {
      this.stripUid = null
    }
    const uid = this.stripUid ?? selected
    const label = uid === null ? undefined : labels.find((l) => l.uid === uid)
    const galaxy = label === undefined ? undefined : galaxies.find((g) => g.uid === uid)
    const view = galaxy === undefined || label === undefined ? null : this.shareOf(galaxy.members, galaxy.stars)
    this.mapShare.render(view)
    if (view === null || label === undefined) {
      return null
    }
    const top = label.y + LABEL_BOX_PX.h / 2 + 1
    const pos = `${Math.round(label.x)}|${Math.round(top)}`
    if (pos !== this.stripPos) {
      this.stripPos = pos
      this.mapShare.root.style.left = `${Math.round(label.x)}px`
      this.mapShare.root.style.top = `${Math.round(top)}px`
    }
    return { x: label.x - STRIP_W / 2, y: top, w: STRIP_W, h: STRIP_H }
  }

  /* A civ's stage picture, the ice one for a civ under the ice. */
  stageIcon(civ: number, stage: number): CivIcon {
    const info = this.d.layer.book.civs.get(civ)
    const ice = info !== undefined && (info.flags & CIV_FLAG.ice) !== 0 && stage <= STAGE.spacefaring
    return ice ? 'ice' : (STAGE_LOOK[stage]?.icon ?? 'rising')
  }

  /* Every tick in DrawPhase.labels: the banners (each tick, they follow the map) and the rail (every RAIL_EVERY_MS). Inside a system the banners and the planets' names are placed together; the names' places are the answer. */
  labels(frame: FrameData | null, at: number, bands: Bands, galaxyBoxes: readonly Box[], width: number, height: number, scene: SceneTags): NameTag[] {
    const begin = performance.now()
    this.frame = frame
    const book = this.d.layer.book
    if (at >= this.railAt) {
      this.railAt = at + RAIL_EVERY_MS / 1000
      this.renderRail(at)
    }
    if (at >= this.boxAt) {
      this.boxAt = at + BOX_EVERY_MS / 1000
      this.uiBoxes = this.panelBoxes()
      this.ruler.refresh()
    }
    const farView = RULES.farView.shown(bands)
    const shown = book.civs.size + book.epitaphs.size > 0 && RULES.civLabels.shown(bands)
    const { anchors } = this.d.layer
    const inSystem = RULES.worldLabels.shown(bands)
    const avoid = [...galaxyBoxes, ...this.uiBoxes, ...(shown && !inSystem ? anchors.flatMap((a) => crownBox(a) ?? []) : [])]
    const placed = this.tags.place({ ...scene, discs: [...scene.discs, ...worksDiscs()] }, inSystem && shown ? this.d.layer.worlds : [], (w) => this.worldItem(w), this.sizes, avoid, width, height)
    this.banners.render(inSystem || !shown ? placed.banners : placeBanners(this.bannerItems(anchors, at, farView), avoid, width, height, farView ? MAX_FAR : MAX_NEAR, this.sizes.banner))
    this.d.layer.noteDom(performance.now() - begin)
    return placed.names
  }

  /* The open panels, the toolbar and the crumbs: banners keep clear of them. */
  private panelBoxes(): Box[] {
    const out: Box[] = []
    for (const el of this.d.ui.querySelectorAll<HTMLElement>(PANEL_SELECTOR)) {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) {
        out.push({ x: r.left, y: r.top, w: r.width, h: r.height })
      }
    }
    return out
  }

  private bannerItems(anchors: readonly CivAnchor[], at: number, farView: boolean): BannerItem[] {
    const book = this.d.layer.book
    const out: BannerItem[] = []
    for (const a of anchors) {
      const info = book.civs.get(a.civ)
      const hue = this.hueOf(a.civ, a.ended)
      const status = this.roster.happening(a.civ, info, at)
      out.push({
        key: `c${a.civ}`,
        civ: a.civ,
        edge: a.edge,
        x: a.x * ART_SCALE,
        y: a.y * ART_SCALE,
        name: civName(this.d.seed, a.civ),
        hue,
        emblem: this.emblemOf(a.civ, a.ended),
        icon: iconUrl(a.ended ? 'ended' : this.stageIcon(a.civ, info?.stage ?? 0), a.ended),
        count: a.ended ? (ruinShown(book.epitaphs.get(a.civ)?.ended ?? book.worldYear, book.worldYear) ? 'ruins' : '') : String(a.stars),
        stars: !a.ended,
        warn: status === 'war' || status === 'brink' || (info !== undefined && dangerOf(info) === 'near'),
        ended: a.ended,
        size: a.ended ? 0 : a.stars,
        small: a.ended || a.stars < SMALL_UNDER || farView,
        crown: crownBox(a),
      })
    }
    return out
  }

  private worldItem(w: WorldLabel): BannerItem {
    const role = w.role === 'capital' ? 'capital' : w.role === 'home' ? 'home world' : 'colony'
    const crown = trimmedIcon('crown')
    return { key: w.key, civ: w.civ, edge: Number.NaN, x: w.x * ART_SCALE, y: w.y * ART_SCALE, name: `${civName(this.d.seed, w.civ)} ${role}`, hue: this.hueOf(w.civ, false), emblem: this.emblemOf(w.civ, false), icon: w.role === 'capital' ? crown.url : '', iconRows: crown.rows, count: '', warn: false, ended: false, size: WORLD_SIZE[w.role], small: w.role === 'colony' }
  }

  /* Each galaxy record's star count by key, from the latest frame, for the rung's towards III. */
  private galaxyStars(): (key: number) => number {
    const stars = new Map<number, number>()
    for (const row of galaxyRowsOf(this.frame?.galaxies)) {
      stars.set(row.key, row.stars)
    }
    return (key) => stars.get(key) ?? 0
  }

  private renderRail(at: number): void {
    const book = this.d.layer.book
    const rows = this.roster.rows(book, at)
    const stars = this.galaxyStars()
    const tally = this.d.layer.tally()
    const trouble = this.roster.troubled(book, at)
    const news = this.roster.news
    const newsGone = news !== null && !book.civs.has(news.civ)
    const newsKey = news === null ? '' : `${news.civ}:${news.at}:${news.title}`
    if (newsKey !== this.lastNews) {
      this.lastNews = newsKey
      if (news !== null) {
        this.rail.flash(news.civ)
      }
    }
    this.rail.render({
      rows: rows.map((r) => this.rowView(r, stars)),
      count: tally.live,
      countTip: countTip(civTipText(tally.starfaring, tally.lights, tally.ended), trouble),
      news: news === null ? null : { key: newsKey, civ: news.civ, hue: this.hueOf(news.civ, newsGone), emblem: this.emblemOf(news.civ, newsGone, true), title: news.title, text: news.text },
      view: this.view,
      selected: this.d.shown?.(at) ?? this.lastPicked,
      watching: this.d.watching?.() ?? -1,
    })
  }

  private rowView(r: RosterRow, stars: (key: number) => number): RailRowView {
    const info = r.ended ? undefined : this.d.layer.book.civs.get(r.civ)
    const hue = this.hueOf(r.civ, r.ended)
    const status = STATUS_LOOK[r.status]
    const stage = STAGE_LOOK[r.stage]
    return {
      civ: r.civ,
      name: r.name,
      hue,
      emblem: this.emblemOf(r.civ, r.ended, true),
      stageIcon: iconUrl(r.ended ? 'ended' : this.stageIcon(r.civ, r.stage), r.ended),
      stageText: stage?.text ?? '',
      stars: r.ended ? r.peak : r.stars,
      badge: r.status === 'home' ? '' : status.text,
      badgeIcon: status.icon === null ? '' : iconUrl(status.icon),
      tone: status.tone,
      trouble: status.trouble,
      sign: r.sign,
      ended: r.ended,
      ask: r.ended ? '' : (this.d.askOf?.(r.civ) ?? ''),
      world: r.ended ? null : this.worldOf(r.civ),
      rung: info === undefined ? undefined : rungOf(rungInputOf(info, this.d.layer.swarms, stars)),
    }
  }
}
