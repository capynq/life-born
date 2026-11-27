import { PATTERN } from '../systems/civ/patterns'
import type { Camera } from '../render/camera'
import { edgeInk, fillInk, routeInk, washInk } from '../render/civInk'
import type { HueBook } from '../render/civHues'
import { C } from '../render/palette'
import { emptyScene, growStamps, INNER_SHARE, type CivScene } from '../render/territory'
import type { BodyView } from '../render/view'
import type { CivBook } from './civBook'
import { LIFE, type CivFx, type Flight, type Pulse } from './civFx'
import type { CivShapes } from './civShapes'

/* The tick's civ scene (LB-124 map A): one filled, bordered region per civ from its settled lights, a crown on the capital, routes along trade links and ships between lights at galaxy zoom, fronts where two civs' regions overlap, and an ended civ's dotted grey outline while it fades. At system zoom the regions fade and the capital, home and colony worlds take a ring in their civ's edge ink and a label. It also lists each civ's anchor (its capital on screen) for the banners. */

export interface CivSceneInput {
  view: BodyView
  camera: Camera
  at: number
  far: number
  system: number
  selected: number
  civView?: boolean
  still?: boolean
  /* A world's place on screen at system zoom, from its host star's view index, body id and planet slot. */
  worldAt?: (index: number, slot: number) => { x: number; y: number } | null
}

export interface CivAnchor {
  civ: number
  x: number
  y: number
  stars: number
  ended: boolean
}

export type WorldRole = 'capital' | 'home' | 'colony'

export interface WorldLabel {
  civ: number
  x: number
  y: number
  role: WorldRole
}

const UNITS = 7
const MIN_INNER_FAR = 3
const MIN_INNER = 3.5
const MAX_INNER = 10
/* Kernel reach per unit of a light's spacing to its second-nearest neighbour: past 1/sqrt(2) two lights that far apart join. */
const SPREAD = 0.8
const MAX_REACH_PX = 16
const STAR_RING_PX = 14
/* How long a settled map stands while the camera holds still (territoryMemo). */
const SETTLE_EVERY_S = 0.25
/* How much the region fades at system zoom, where the world rings take over. */
const SYSTEM_FADE = 0.6
const TRADE_REACH_PX = 70
const MAX_SHIP_PX = 2000
const WAR_SWAP_S = 1.6
const FLASH_HZ = 3
const ROUTES_UNTIL_FAR = 0.6
const MARKS_UNTIL_FAR = 0.25
const SYSTEM_MARKS_FROM = 0.3
const WORLD_RING_PX = 6
const WORLD_REACH_PX = 400
const MARK_ALPHA = 0.55
const VIEW_DENSITY = 0.62
const DENSITY = 0.5
const ENDED_GROUP = -1000

export class CivMapBuilder {
  readonly scene: CivScene = emptyScene()
  readonly anchors: CivAnchor[] = []
  readonly worlds: WorldLabel[] = []
  readonly inView = new Set<number>()
  seen = false
  rowX = new Float32Array(0)
  rowY = new Float32Array(0)

  constructor(
    private readonly book: CivBook,
    private readonly fx: CivFx,
    private readonly hues: HueBook,
    private readonly shapes: CivShapes,
  ) {}

  screen(input: CivSceneInput, sys: number, pad: number): { x: number; y: number } | null {
    const i = this.book.indexOfSys.get(sys)
    if (i === undefined) {
      return null
    }
    const { camera, view } = input
    const x = camera.worldToScreenX(view.x[i])
    const y = camera.worldToScreenY(view.y[i])
    if (x < -pad || y < -pad || x > camera.viewW + pad || y > camera.viewH + pad) {
      return null
    }
    return { x, y }
  }

  onScreen(input: CivSceneInput, r: number, pad: number): boolean {
    const x = this.rowX[r]
    const y = this.rowY[r]
    return x >= -pad && y >= -pad && x <= input.camera.viewW + pad && y <= input.camera.viewH + pad
  }

  /* Each light row's screen place, once per scene; NaN for a system this frame does not hold. */
  placeRows(input: CivSceneInput): void {
    const b = this.book
    if (this.rowX.length < b.count) {
      this.rowX = new Float32Array(Math.max(b.count, this.rowX.length * 2))
      this.rowY = new Float32Array(this.rowX.length)
    }
    const { camera, view } = input
    for (let r = 0; r < b.count; r++) {
      const i = b.indexOfRow(r)
      this.rowX[r] = i < 0 ? Number.NaN : camera.worldToScreenX(view.x[i])
      this.rowY[r] = i < 0 ? Number.NaN : camera.worldToScreenY(view.y[i])
    }
  }

  /* The kernel reach of a light in pixels: by zoom and by how firmly it is held (its share), widened to its spacing so a civ's lights join into one region; never under a few pixels, never past MAX_REACH_PX. */
  private reach(input: CivSceneInput, share: number, space = 0): number {
    const floor = MIN_INNER_FAR + (MIN_INNER - MIN_INNER_FAR) * (1 - input.far)
    const inner = Math.min(MAX_INNER, Math.max(floor, UNITS * input.camera.zoom * (0.8 + 0.4 * share)))
    const held = 0.85 + 0.15 * share
    return Math.min(MAX_REACH_PX, Math.max(inner / INNER_SHARE, SPREAD * space * input.camera.zoom * held))
  }

  build(input: CivSceneInput): CivScene {
    const out = this.scene
    out.rings.length = 0
    out.diamonds.length = 0
    out.dots.length = 0
    out.lines.length = 0
    out.crowns.length = 0
    out.ships.length = 0
    this.anchors.length = 0
    this.worlds.length = 0
    this.seen = false
    out.view = input.civView === true
    out.density = out.view ? VIEW_DENSITY : DENSITY
    out.flash = input.still === true ? 0 : Math.floor(input.at * FLASH_HZ) & 1
    out.fronts = input.system < 0.5
    out.shipAlpha = 1 - input.system * 0.5
    out.at = input.at
    out.pose.x = input.camera.x
    out.pose.y = input.camera.y
    out.pose.zoom = input.camera.zoom
    out.stale = SETTLE_EVERY_S
    this.fillStamps(input)
    if (input.far < ROUTES_UNTIL_FAR && input.system < 0.5) {
      this.addRoutes(input)
      this.addShips(input)
    }
    if (input.far < MARKS_UNTIL_FAR && input.system < 0.5) {
      this.addMarks(input)
    }
    if (input.system >= SYSTEM_MARKS_FROM && input.worldAt !== undefined) {
      this.addWorlds(input)
    }
    this.addPulses(input)
    return out
  }

  private fillStamps(input: CivSceneInput): void {
    const b = this.book
    const fx = this.fx
    const { order } = this.shapes
    const out = this.scene
    out.stamps = growStamps(out.stamps, b.count + b.civs.size + fx.embers.length)
    const s = out.stamps
    const fade = 1 - SYSTEM_FADE * input.system
    const swap = Math.floor(input.at / WAR_SWAP_S) & 1
    let n = 0
    for (const shape of this.shapes.shapes) {
      const info = b.civs.get(shape.civ)
      const hue = this.hues.hueOf(shape.civ)
      if (info === undefined || hue < 0) {
        continue
      }
      const war = info.pattern === PATTERN.civilWar
      const start = n
      const put = (x: number, y: number, share: number, faction: boolean, space = 0): void => {
        s.x[n] = x
        s.y[n] = y
        s.r[n] = this.reach(input, share, space)
        s.group[n] = shape.civ
        s.team[n] = shape.team
        s.fill[n] = war && faction === (swap === 1) ? routeInk(hue) : fillInk(hue)
        s.wash[n] = washInk(hue)
        s.edge[n] = edgeInk(hue)
        s.alpha[n] = fade
        s.ended[n] = 0
        n++
      }
      for (let k = shape.from; k < shape.to; k++) {
        const r = order[k]
        if (!this.onScreen(input, r, MAX_REACH_PX)) {
          continue
        }
        put(this.rowX[r], this.rowY[r], b.share[r], (b.flags[r] & 2) !== 0, this.shapes.space[k])
        s.alpha[n - 1] = fade * fx.fadeInOf(b.sys[r], shape.civ, input.at)
      }
      const capital = this.capitalOf(input, shape.civ, shape.capital)
      if (shape.from === shape.to && capital !== null) {
        put(capital.x, capital.y, 1, false)
      }
      if (capital !== null) {
        this.anchors.push({ civ: shape.civ, x: capital.x, y: capital.y, stars: Math.max(1, info.lights), ended: false })
        out.crowns.push(capital.x, capital.y, 1 - input.system * 0.6)
      } else if (n > start) {
        this.anchors.push({ civ: shape.civ, x: s.x[start], y: s.y[start], stars: Math.max(1, info.lights), ended: false })
      }
      if (n > start) {
        this.seen = true
      }
    }
    for (const e of fx.embers) {
      const p = this.screen(input, e.sys, 12)
      if (p === null) {
        continue
      }
      const u = (input.at - e.born) / LIFE.ember
      s.x[n] = p.x
      s.y[n] = p.y
      s.r[n] = this.reach(input, 1)
      s.group[n] = ENDED_GROUP - e.civ
      s.team[n] = ENDED_GROUP - e.civ
      s.fill[n] = C.slate
      s.wash[n] = 0
      s.edge[n] = C.slate
      s.alpha[n] = Math.max(0, 1 - u) * fade
      s.ended[n] = 1
      n++
    }
    s.n = sortEmbers(s, n)
    this.endedAnchors(input)
  }

  private capitalOf(input: CivSceneInput, civ: number, row: number): { x: number; y: number } | null {
    if (row >= 0) {
      return this.onScreen(input, row, 8) ? { x: this.rowX[row], y: this.rowY[row] } : null
    }
    const info = this.book.civs.get(civ)
    return info === undefined ? null : this.screen(input, this.book.capitalSysOf(info), 8)
  }

  private endedAnchors(input: CivSceneInput): void {
    const shown = new Set<number>()
    for (const e of this.fx.embers) {
      if (shown.has(e.civ) || input.at - e.born > LIFE.ember * 0.8) {
        continue
      }
      const sys = this.book.epitaphs.get(e.civ)?.homeSys ?? e.sys
      const p = this.screen(input, sys, 8) ?? this.screen(input, e.sys, 8)
      if (p !== null) {
        shown.add(e.civ)
        this.anchors.push({ civ: e.civ, x: p.x, y: p.y, stars: this.book.epitaphs.get(e.civ)?.peak ?? 1, ended: true })
      }
    }
  }

  /* Trade routes as dashed lines in the route ink; the selected light's civ draws solid. */
  private addRoutes(input: CivSceneInput): void {
    const b = this.book
    const { routes, routeCount } = this.shapes
    const selectedCiv = this.civAt(input.selected)
    for (let k = 0; k < routeCount; k++) {
      const p = routes[2 * k]
      const q = routes[2 * k + 1]
      const hue = this.hues.hueOf(b.civ[p])
      if (hue < 0 || !this.onScreen(input, p, TRADE_REACH_PX) || !this.onScreen(input, q, TRADE_REACH_PX)) {
        continue
      }
      if (Math.abs(this.rowX[q] - this.rowX[p]) + Math.abs(this.rowY[q] - this.rowY[p]) > 2 * TRADE_REACH_PX) {
        continue
      }
      const chosen = b.civ[p] === selectedCiv
      const boom = b.civs.get(b.civ[p])?.pattern === PATTERN.tradeBoom
      this.scene.lines.push(this.rowX[p], this.rowY[p], this.rowX[q], this.rowY[q], routeInk(hue), chosen || boom ? 0.95 : 0.7, chosen ? 1 : 2)
    }
  }

  private civAt(index: number): number {
    const b = this.book
    if (index < 0) {
      return -1
    }
    for (let r = 0; r < b.count; r++) {
      if (!b.isMark(r) && b.indexOfRow(r) === index) {
        return b.civ[r]
      }
    }
    return -1
  }

  private addShips(input: CivSceneInput): void {
    for (const f of this.fx.flights.values()) {
      const hue = this.book.civs.has(f.civ) && this.inView.has(f.civ) ? this.hues.hueOf(f.civ) : -1
      const a = hue < 0 ? null : this.screen(input, f.from, MAX_SHIP_PX)
      const z = hue < 0 ? null : this.screen(input, f.to, MAX_SHIP_PX)
      if (a !== null && z !== null) {
        this.addShip(input, f, a, z, hue)
      }
    }
  }

  private addShip(input: CivSceneInput, f: Flight, a: { x: number; y: number }, z: { x: number; y: number }, hue: number): void {
    const u = this.fx.progress(f, this.book.worldYear, input.at)
    const x = a.x + (z.x - a.x) * u
    const y = a.y + (z.y - a.y) * u
    if (x < 0 || y < 0 || x > input.camera.viewW || y > input.camera.viewH) {
      return
    }
    if (f.probe) {
      this.scene.dots.push(x, y, edgeInk(hue), 0.7)
      return
    }
    const back = Math.max(0, u - 0.12)
    this.scene.ships.push(x, y, a.x + (z.x - a.x) * back, a.y + (z.y - a.y) * back, routeInk(hue))
  }

  /* Probe marks: one diamond per light (its newest maker), only close in. */
  private addMarks(input: CivSceneInput): void {
    const b = this.book
    const newest = new Map<number, number>()
    for (let r = 0; r < b.count; r++) {
      if (b.isMark(r) && this.hues.hueOf(b.civ[r]) >= 0) {
        const held = newest.get(b.sys[r])
        if (held === undefined || b.since[r] > b.since[held]) {
          newest.set(b.sys[r], r)
        }
      }
    }
    for (const r of newest.values()) {
      if (this.onScreen(input, r, 4)) {
        this.scene.diamonds.push(this.rowX[r], this.rowY[r], 3, edgeInk(this.hues.hueOf(b.civ[r])), MARK_ALPHA, 0, 1)
      }
    }
    for (const f of this.fx.fades) {
      const hue = this.hues.hueOf(f.civ)
      const p = hue < 0 || newest.has(f.sys) ? null : this.screen(input, f.sys, 4)
      if (p !== null) {
        this.scene.diamonds.push(p.x, p.y, 3, edgeInk(hue), MARK_ALPHA * (1 - (input.at - f.born) / LIFE.markFade), 0, 1)
      }
    }
  }

  /* System zoom: the capital, the home world and each colony world on screen take a ring in their civ's edge ink, and a label. */
  private addWorlds(input: CivSceneInput): void {
    const b = this.book
    const worldAt = input.worldAt
    if (worldAt === undefined) {
      return
    }
    const alpha = Math.min(1, (input.system - SYSTEM_MARKS_FROM) / (1 - SYSTEM_MARKS_FROM) + 0.3)
    const done = new Set<string>()
    const mark = (civ: number, index: number, host: number, slot: number, role: WorldRole): void => {
      const hue = this.hues.hueOf(civ)
      const key = `${host}:${slot}`
      if (hue < 0 || index < 0 || host < 0 || slot < 0 || done.has(key)) {
        return
      }
      const p = worldAt(index, slot)
      if (p === null || p.x < -10 || p.y < -10 || p.x > input.camera.viewW + 10 || p.y > input.camera.viewH + 10) {
        return
      }
      done.add(key)
      this.scene.rings.push(p.x, p.y, WORLD_RING_PX, edgeInk(hue), alpha)
      if (role === 'capital') {
        this.scene.rings.push(p.x, p.y, WORLD_RING_PX + 2, edgeInk(hue), alpha * 0.6)
        this.scene.crowns.push(p.x, p.y - WORLD_RING_PX + 3, alpha)
      }
      this.worlds.push({ civ, x: p.x, y: p.y, role })
    }
    const indexOfHost = (host: number): number => (host < 0 ? -1 : (b.indexOfSys.get(b.sysOfHost(host)) ?? -1))
    for (const info of b.civs.values()) {
      if (info.seatSlot < 0) {
        this.starCapital(input, info.id, indexOfHost(info.seatHost), alpha)
      }
      mark(info.id, indexOfHost(info.seatHost), info.seatHost, info.seatSlot, 'capital')
      if (info.lostAt < 0 || info.lostHost !== info.homeHost) {
        mark(info.id, indexOfHost(info.homeHost), info.homeHost, info.slot, 'home')
      }
    }
    for (let r = 0; r < b.count; r++) {
      if (!b.isMark(r) && b.colony[r] >= 0 && this.onScreen(input, r, WORLD_REACH_PX)) {
        mark(b.civ[r], b.indexOfRow(r), b.host[r], b.colony[r], 'colony')
      }
    }
  }

  /* A civ whose seat is a star (a breakaway, which has no home world): the crown and a double ring go round the star itself. */
  private starCapital(input: CivSceneInput, civ: number, index: number, alpha: number): void {
    const hue = this.hues.hueOf(civ)
    if (hue < 0 || index < 0 || index >= input.view.count) {
      return
    }
    const x = input.camera.worldToScreenX(input.view.x[index])
    const y = input.camera.worldToScreenY(input.view.y[index])
    if (x < -10 || y < -10 || x > input.camera.viewW + 10 || y > input.camera.viewH + 10) {
      return
    }
    const r = STAR_RING_PX
    this.scene.rings.push(x, y, r, edgeInk(hue), alpha, x, y, r + 2, edgeInk(hue), alpha * 0.6)
    this.scene.crowns.push(x, y - r + 3, alpha)
    this.worlds.push({ civ, x, y: y - r + 2, role: 'capital' })
  }

  private pulseSys(p: Pulse): number {
    if (p.sys >= 0) {
      return p.sys
    }
    const info = this.book.civs.get(p.civ)
    return info === undefined ? -1 : this.book.capitalSysOf(info)
  }

  private addPulses(input: CivSceneInput): void {
    const k = input.far > 0.5 ? 0.6 : 1
    for (const p of this.fx.pulses) {
      const hue = this.inView.has(p.civ) ? this.hues.hueOf(p.civ) : -1
      const at = hue < 0 ? null : this.screen(input, this.pulseSys(p), 12)
      if (at === null || (k < 1 && (p.kind === 'settle' || p.kind === 'lose'))) {
        continue
      }
      const big = p.kind === 'found' || p.kind === 'split' || p.kind === 'meet'
      const u = (input.at - p.born) / (big ? LIFE.found : LIFE.pulse)
      const fade = 1 - u
      const rings = this.scene.rings
      if (p.kind === 'settle') {
        rings.push(at.x, at.y, 1.5 + 6 * u, edgeInk(hue), fade * 0.9)
      } else if (p.kind === 'lose') {
        rings.push(at.x, at.y, 6 - 4.5 * u, C.slate, fade * 0.7)
      } else if (p.kind === 'found') {
        rings.push(at.x, at.y, k * (3 + 16 * u), edgeInk(hue), fade * 0.9, at.x, at.y, k * (3 + 10 * u), fillInk(hue), fade * 0.9)
      } else if (p.kind === 'split') {
        rings.push(at.x, at.y, k * (3 + 12 * u), C.mist, fade * 0.8, at.x, at.y, k * (2 + 7 * u), edgeInk(hue), fade)
      } else {
        rings.push(at.x, at.y, k * (4 + 10 * u), C.mist, fade * 0.8)
      }
    }
  }
}

/* Embers arrive in event order; the renderer needs each ended civ's stamps in one run. */
function sortEmbers(s: CivScene['stamps'], n: number): number {
  let first = 0
  while (first < n && s.ended[first] === 0) {
    first++
  }
  if (n - first < 2) {
    return n
  }
  const idx = Array.from({ length: n - first }, (_, k) => first + k).sort((p, q) => s.group[p] - s.group[q])
  const copy = idx.map((k) => [s.x[k], s.y[k], s.r[k], s.group[k], s.alpha[k]] as const)
  copy.forEach(([x, y, r, group, alpha], k) => {
    const at = first + k
    s.x[at] = x
    s.y[at] = y
    s.r[at] = r
    s.group[at] = group
    s.team[at] = group
    s.alpha[at] = alpha
  })
  return n
}
