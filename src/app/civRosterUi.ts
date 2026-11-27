import type { SimEvent } from '../engine/events'
import { ART_SCALE } from '../config'
import { CIV_FLAG } from '../features/civs/frame'
import { civName } from '../names/civNames'
import { STAGE } from '../systems/civ/config'
import { ENDED_HEX, hueHex } from '../render/civInk'
import { CivBanners, placeBanners, type BannerItem, type Box } from '../ui/civBanners'
import { emblemUrl, iconUrl, type CivIcon } from '../ui/civIcons'
import { CivRail, type RailRowView } from '../ui/civRail'
import type { FocusTarget } from '../ui/feedTypes'
import type { KeyValueStorage } from '../ui/onboarding'
import type { FrameData } from '../worker/protocol'
import type { CivLayer, CivAnchor, WorldLabel } from './civLayer'
import { CivRoster, STAGE_LOOK, STATUS_LOOK, type RosterRow } from './civRoster'

/* The page's civ presence (LB-124): the roster rail, the map banners and the civilisations view flag. It owns the view flag and the rail's open state (kept in its own storage key, like the help groups); a pick goes through `focus`, the same jump the ask panel and the Story use (FeedFocus: SelectionControl selects, CameraControl flies), so it adds no pose or follow writer. */

export interface CivPresenceDeps {
  seed: number
  ui: HTMLElement
  layer: CivLayer
  storage: KeyValueStorage
  focus(target: FocusTarget): void
  /* A jump from the rail, J or the card's other civs opens the card there on Civilisation. */
  civTab?(sysId: number, planet: number | null): void
  /* The rail's Watch button (LB-124 watch), and which civ is watched now (-1 for none). */
  watch?(civ: number): void
  watching?(): number
}

export const CIV_RAIL_KEY = 'lifeborn.civRail'
const RAIL_EVERY_MS = 250
const BOX_EVERY_MS = 500
const MAX_FAR = 12
const MAX_NEAR = 16
const SMALL_UNDER = 3
const SYSTEM_LABELS_FROM = 0.5
const PANEL_SELECTOR = ':scope > .panel, :scope > .controls, :scope > .breadcrumb, :scope > .codex-dock'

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
  view = false
  private lastPicked = -1
  private railAt = 0
  private boxAt = 0
  private uiBoxes: Box[] = []
  private lastNews = ''
  private readonly places = new Map<number, Place>()
  private placesRev = -1
  private frame: FrameData | null = null

  constructor(private readonly d: CivPresenceDeps) {
    this.roster = new CivRoster(d.seed)
    this.banners = new CivBanners(d.ui, (civ) => this.pick(civ))
    this.rail = new CivRail(d.ui, { pick: (civ) => this.pick(civ), watch: (civ) => d.watch?.(civ), toggleView: () => this.toggleView(), collapsed: (open) => d.storage.set(CIV_RAIL_KEY, open ? 'open' : 'closed') }, d.storage.get(CIV_RAIL_KEY) !== 'closed')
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

  /* A civ's stage picture, the ice one for a civ under the ice. */
  stageIcon(civ: number, stage: number): CivIcon {
    const info = this.d.layer.book.civs.get(civ)
    const ice = info !== undefined && (info.flags & CIV_FLAG.ice) !== 0 && stage <= STAGE.spacefaring
    return ice ? 'ice' : (STAGE_LOOK[stage]?.icon ?? 'rising')
  }

  /* Every tick in DrawPhase.labels: the banners (each tick, they follow the map) and the rail (every RAIL_EVERY_MS). */
  labels(frame: FrameData | null, at: number, system: number, far: number, galaxyBoxes: readonly Box[], width: number, height: number): void {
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
    }
    const items = system >= SYSTEM_LABELS_FROM ? this.worldItems(this.d.layer.worlds) : this.bannerItems(this.d.layer.anchors, at, far)
    const avoid = this.uiBoxes.length === 0 ? galaxyBoxes : [...galaxyBoxes, ...this.uiBoxes]
    this.banners.render(book.civs.size + book.epitaphs.size === 0 ? [] : placeBanners(items, avoid, width, height, far > 0.5 ? MAX_FAR : MAX_NEAR))
    this.d.layer.noteDom(performance.now() - begin)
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

  private bannerItems(anchors: readonly CivAnchor[], at: number, far: number): BannerItem[] {
    const book = this.d.layer.book
    const out: BannerItem[] = []
    for (const a of anchors) {
      const info = book.civs.get(a.civ)
      const hue = this.hueOf(a.civ, a.ended)
      const status = this.roster.statusOf(a.civ, info, at)
      out.push({
        key: `c${a.civ}`,
        civ: a.civ,
        edge: a.edge,
        x: a.x * ART_SCALE,
        y: a.y * ART_SCALE,
        name: civName(this.d.seed, a.civ),
        hue,
        emblem: emblemUrl(this.d.seed, a.civ, hue),
        icon: iconUrl(a.ended ? 'ended' : this.stageIcon(a.civ, info?.stage ?? 0), a.ended),
        count: a.ended ? 'ruins' : `${a.stars}★`,
        warn: status === 'war' || status === 'brink',
        ended: a.ended,
        size: a.ended ? 0 : a.stars,
        small: a.ended || a.stars < SMALL_UNDER || far > 0.5,
      })
    }
    return out
  }

  private worldItems(worlds: readonly WorldLabel[]): BannerItem[] {
    return worlds.map((w) => {
      const hue = this.hueOf(w.civ, false)
      const role = w.role === 'capital' ? 'capital' : w.role === 'home' ? 'home world' : 'colony'
      return { key: `w${w.civ}:${w.role}:${Math.round(w.x)}`, civ: w.civ, edge: Number.NaN, x: w.x * ART_SCALE, y: w.y * ART_SCALE, name: `${civName(this.d.seed, w.civ)} ${role}`, hue, emblem: emblemUrl(this.d.seed, w.civ, hue), icon: w.role === 'capital' ? iconUrl('crown') : '', count: '', warn: false, ended: false, size: w.role === 'capital' ? 3 : w.role === 'home' ? 2 : 1, small: w.role === 'colony' }
    })
  }

  private renderRail(at: number): void {
    const book = this.d.layer.book
    const rows = this.roster.rows(book, at)
    const live = rows.filter((r) => !r.ended).length
    const trouble = this.roster.troubled(book, at)
    const news = this.roster.news
    const newsKey = news === null ? '' : `${news.civ}:${news.at}:${news.title}`
    if (newsKey !== this.lastNews) {
      this.lastNews = newsKey
      if (news !== null) {
        this.rail.flash(news.civ)
      }
    }
    this.rail.render({
      rows: rows.map((r) => this.rowView(r)),
      head: `${live} alive${trouble > 0 ? ` · ${trouble} in trouble` : ''}`,
      news: news === null ? null : { key: newsKey, hue: this.hueOf(news.civ, news.icon === 'ended'), emblem: emblemUrl(this.d.seed, news.civ, this.hueOf(news.civ, news.icon === 'ended')), title: news.title, text: news.text },
      view: this.view,
      selected: this.lastPicked,
      watching: this.d.watching?.() ?? -1,
    })
  }

  private rowView(r: RosterRow): RailRowView {
    const hue = this.hueOf(r.civ, r.ended)
    const status = STATUS_LOOK[r.status]
    const stage = STAGE_LOOK[r.stage]
    return {
      civ: r.civ,
      name: r.name,
      hue,
      emblem: emblemUrl(this.d.seed, r.civ, hue),
      stageIcon: iconUrl(r.ended ? 'ended' : this.stageIcon(r.civ, r.stage), r.ended),
      stageText: stage?.text ?? '',
      count: r.ended ? `peak ${r.peak}★` : `${r.stars}★`,
      badge: r.status === 'home' ? '' : status.text,
      badgeIcon: status.icon === null ? '' : iconUrl(status.icon),
      tone: status.tone,
      trouble: status.trouble,
      ended: r.ended,
      history: r.history,
      peak: r.peak,
      rev: r.rev,
    }
  }
}
