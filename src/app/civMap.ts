import { PATTERN } from '../systems/civ/patterns'
import type { Camera } from '../render/camera'
import { edgeInk, fillInk, routeInk, washInk } from '../render/civInk'
import type { HueBook } from '../render/civHues'
import { C } from '../render/palette'
import { emptyScene, growStamps, INNER_SHARE, type CivScene } from '../render/territory'
import type { BodyView } from '../render/view'
import type { CivBook } from './civBook'
import { LIFE, type CivFx } from './civFx'
import { TradeFlow } from './civFlow'
import { addMarks, addPulses, addRoutes, addShips, addWorlds } from './civMapMarks'
import type { CivShapes } from './civShapes'
import { groundCapped, RULES } from './zoomLadder'
import { GROUND_WORLD, MAX_REACH_PX } from './zoomLadder.constants'

/* The tick's civ scene (LB-124 map A): one stamp per settled light, each civ's stamps in one run, for the territory renderer, which draws settled ground (where any civ's lights are) and gives a stretch of it to one civ only where that civ clearly holds it, the rest shared (map6: a galaxy's civs are interleaved star by star, so a region per civ would be false), in stripes of the two civs that hold most there at galaxy zoom; closer in, a pip in its civ's hue on every settled star, so each star's owner shows; a crown on the capital, routes along trade links and ships between lights at galaxy zoom, a border line only where two civs that chose a border meet, and an ended civ's dotted grey outline while it fades. At system zoom the regions fade and the capital, home and colony worlds take a ring in their civ's edge ink and a label (civMapMarks). It also lists each civ's anchor (its capital on screen) for the banners. */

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
  /* The radius on screen of the plates round a swarmed star, by its view index. */
  plateAt?: (index: number) => number
}

export interface CivAnchor {
  civ: number
  x: number
  y: number
  stars: number
  ended: boolean
  /* For a civ in view whose capital is off screen: the anchor sits at the screen's edge toward the capital, and this is the direction to it (radians, screen axes); NaN otherwise. */
  edge: number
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
/* How long a settled map stands while the camera holds still (territoryMemo). */
const SETTLE_EVERY_S = 0.25
const WAR_SWAP_S = 1.6
const VIEW_DENSITY = 0.62
const DENSITY = 0.5
/* Shared ground: at galaxy zoom (while the ground's reach is capped) nothing in the default view, stripes of its two strongest civs in the civilisations view; closer in, quiet grey under the star pips, which carry the colour. */
const STRIPE_DENSITY = 0.6
const VIEW_SHARED_DENSITY = 0.3
const SHARED_DENSITY = 0.16
const ENDED_GROUP = -1000
/* How far inside the screen's edge an off-screen capital's banner anchors. */
const EDGE_INSET_PX = 8

export class CivMapBuilder {
  readonly scene: CivScene = emptyScene()
  readonly anchors: CivAnchor[] = []
  readonly worlds: WorldLabel[] = []
  /* The plates on screen at system zoom (art px), which the world labels keep off. */
  readonly plateDiscs: { x: number; y: number; r: number }[] = []
  readonly inView = new Set<number>()
  seen = false
  rowX = new Float32Array(0)
  rowY = new Float32Array(0)
  /* The pairs of civs that chose a border (CivChronicle), the only fact a border line is drawn from. */
  borders: ReadonlySet<number> = new Set()
  /* The systems whose star's plates show whose it is, so it gets no pip (SwarmIndex.plated). */
  plated: ReadonlySet<number> = new Set()
  /* The routes addRoutes drew this scene (indexes into shapes.routes), the only lanes trade flow runs on. */
  readonly drawn: number[] = []
  readonly tradeFlow = new TradeFlow()

  constructor(
    readonly book: CivBook,
    readonly fx: CivFx,
    readonly hues: HueBook,
    readonly shapes: CivShapes,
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

  /* The kernel reach of a light in pixels: the settled ground's world reach, fading towards system zoom to the star's own reach (by zoom and by how firmly it is held, its share); never under a few pixels, never past MAX_REACH_PX. */
  private reach(input: CivSceneInput, share: number): number {
    const floor = MIN_INNER_FAR + (MIN_INNER - MIN_INNER_FAR) * (1 - input.far)
    const inner = Math.min(MAX_INNER, Math.max(floor, UNITS * input.camera.zoom * (0.8 + 0.4 * share)))
    return Math.min(MAX_REACH_PX, Math.max(inner / INNER_SHARE, GROUND_WORLD * input.camera.zoom * (1 - input.system)))
  }

  build(input: CivSceneInput): CivScene {
    const out = this.scene
    out.rings.length = 0
    out.diamonds.length = 0
    out.dots.length = 0
    out.lines.length = 0
    out.crowns.length = 0
    out.ships.length = 0
    out.pips.length = 0
    this.anchors.length = 0
    this.worlds.length = 0
    this.plateDiscs.length = 0
    this.drawn.length = 0
    this.seen = false
    out.view = input.civView === true
    out.density = out.view ? VIEW_DENSITY : DENSITY
    const far = groundCapped(input.camera.zoom)
    out.stripes = far && out.view
    out.quiet = far && !out.view
    out.sharedDensity = out.stripes ? STRIPE_DENSITY : out.view ? VIEW_SHARED_DENSITY : SHARED_DENSITY
    out.fronts = RULES.fronts.shown(input)
    out.borders = this.borders
    out.shipAlpha = RULES.ships.alpha(input)
    out.at = input.at
    out.pose.x = input.camera.x
    out.pose.y = input.camera.y
    out.pose.zoom = input.camera.zoom
    out.stale = SETTLE_EVERY_S
    this.fillStamps(input)
    if (RULES.routes.shown(input)) {
      addRoutes(this, input)
      if (RULES.tradeFlow.shown(input)) {
        this.tradeFlow.add(this)
      }
    }
    if (RULES.ships.shown(input)) {
      addShips(this, input)
    }
    if (RULES.probes.shown(input)) {
      addMarks(this, input)
    }
    if (RULES.systemMarks.shown(input) && input.worldAt !== undefined) {
      addWorlds(this, input)
    }
    addPulses(this, input)
    return out
  }

  private fillStamps(input: CivSceneInput): void {
    const b = this.book
    const fx = this.fx
    const { order } = this.shapes
    const out = this.scene
    out.stamps = growStamps(out.stamps, b.count + b.civs.size + fx.embers.length)
    const s = out.stamps
    const fade = RULES.regions.alpha(input)
    const swap = input.still === true ? 0 : Math.floor(input.at / WAR_SWAP_S) & 1
    const pips = !out.stripes && !out.quiet && RULES.pips.shown(input) ? RULES.pips.alpha(input) : 0
    let n = 0
    for (const shape of this.shapes.shapes) {
      const info = b.civs.get(shape.civ)
      const hue = this.hues.hueOf(shape.civ)
      if (info === undefined || hue < 0) {
        continue
      }
      const pattern = this.hues.patternOf(shape.civ)
      const war = info.pattern === PATTERN.civilWar
      const start = n
      const put = (x: number, y: number, share: number, faction: boolean): void => {
        s.x[n] = x
        s.y[n] = y
        s.r[n] = this.reach(input, share)
        s.group[n] = shape.civ
        s.team[n] = shape.team
        s.fill[n] = war && faction === (swap === 1) ? routeInk(hue) : fillInk(hue)
        s.wash[n] = washInk(hue)
        s.edge[n] = edgeInk(hue)
        s.alpha[n] = fade
        s.ended[n] = 0
        s.pattern[n] = pattern
        n++
      }
      for (let k = shape.from; k < shape.to; k++) {
        const r = order[k]
        if (!this.onScreen(input, r, MAX_REACH_PX)) {
          continue
        }
        put(this.rowX[r], this.rowY[r], b.share[r], (b.flags[r] & 2) !== 0)
        s.alpha[n - 1] = fade * fx.fadeInOf(b.sys[r], shape.civ, input.at)
        if (this.plated.has(b.sys[r])) {
          s.alpha[n - 1] *= 1 - input.system
        }
        if (pips > 0 && !this.plated.has(b.sys[r]) && this.onScreen(input, r, 2)) {
          out.pips.push(this.rowX[r], this.rowY[r], s.fill[n - 1], pips * s.alpha[n - 1], pattern)
        }
      }
      const capital = this.capitalOf(input, shape.civ, shape.capital)
      if (shape.from === shape.to && capital !== null) {
        put(capital.x, capital.y, 1, false)
      }
      if (capital !== null) {
        const plates = this.platesOf(input, b.capitalSysOf(info))
        const y = capital.y - Math.max(0, plates - 1)
        this.anchors.push({ civ: shape.civ, x: capital.x, y, stars: Math.max(1, info.lights), ended: false, edge: Number.NaN })
        out.crowns.push(capital.x, y, RULES.crowns.alpha(input) * (plates > 0 ? 1 - input.system : 1))
      } else if (n > start) {
        this.anchors.push(this.edgeAnchor(input, shape.civ, shape.capital, Math.max(1, info.lights)) ?? { civ: shape.civ, x: s.x[start], y: s.y[start], stars: Math.max(1, info.lights), ended: false, edge: Number.NaN })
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
      s.pattern[n] = 0
      n++
    }
    s.n = sortEmbers(s, n)
    this.endedAnchors(input)
  }

  /* The radius on screen of the plates round a system's star, 0 with none: the crown, the banner and the seat's rings stand outside them. */
  platesOf(input: CivSceneInput, sys: number): number {
    const index = this.plated.has(sys) ? this.book.indexOfSys.get(sys) : undefined
    return index === undefined ? 0 : (input.plateAt?.(index) ?? 0)
  }

  private capitalOf(input: CivSceneInput, civ: number, row: number): { x: number; y: number } | null {
    if (row >= 0) {
      return this.onScreen(input, row, 8) ? { x: this.rowX[row], y: this.rowY[row] } : null
    }
    const info = this.book.civs.get(civ)
    return info === undefined ? null : this.screen(input, this.book.capitalSysOf(info), 8)
  }

  /* A civ in view whose capital is off screen: its anchor at the screen's edge on the line from the centre to the capital. */
  private edgeAnchor(input: CivSceneInput, civ: number, row: number, stars: number): CivAnchor | null {
    const info = this.book.civs.get(civ)
    const at = row >= 0 && Number.isFinite(this.rowX[row]) ? { x: this.rowX[row], y: this.rowY[row] } : info === undefined ? null : this.screen(input, this.book.capitalSysOf(info), Infinity)
    if (at === null) {
      return null
    }
    const { viewW, viewH } = input.camera
    const dx = at.x - viewW / 2
    const dy = at.y - viewH / 2
    const reach = Math.min(Math.abs(dx) > 0 ? (viewW / 2 - EDGE_INSET_PX) / Math.abs(dx) : Infinity, Math.abs(dy) > 0 ? (viewH / 2 - EDGE_INSET_PX) / Math.abs(dy) : Infinity)
    if (!Number.isFinite(reach) || reach >= 1) {
      return null
    }
    return { civ, x: viewW / 2 + dx * reach, y: viewH / 2 + dy * reach, stars, ended: false, edge: Math.atan2(dy, dx) }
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
        this.anchors.push({ civ: e.civ, x: p.x, y: p.y, stars: this.book.epitaphs.get(e.civ)?.peak ?? 1, ended: true, edge: Number.NaN })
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
