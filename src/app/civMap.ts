import { ART_SCALE } from '../config'
import type { Galaxy } from '../galaxies/trackerTypes'
import type { Camera } from '../render/camera'
import type { HueBook } from '../render/civHues'
import { crownPlate } from '../render/civMarks'
import { over } from '../render/glass/ease'
import { DIM, DIM_HELD, DIM_STEPS, DIM_ZOOM, FOCUS_S } from '../render/glass/glass.constants'
import { crownAt } from '../render/glass/glassMarks'
import { HELD } from '../render/glass/held'
import { emptyScene, type CivScene } from '../render/territoryScene'
import type { BodyView } from '../render/view'
import type { CivBook } from './civBook'
import { LIFE, type CivFx } from './civFx'
import { TradeFlow } from './civFlow'
import { CivCrowns } from './civCrowns'
import { fillHeld, reachAt } from './civHeld'
import { addMarks, addPulses, addRoutes, addShips, addWorlds, civAt } from './civMapMarks'
import { CivRings } from './civRings'
import type { CivShapes } from './civShapes'
import { RULES } from './zoomLadder'

/* The tick's civ scene (LB-124 map A, LB-133 stained glass): the held stars near the view (civHeld), whose ground the renderer settles and paints (render/glass); the trade lanes and the ships between lights at galaxy zoom; a share ring round each inhabited galaxy seen from afar (civRings); and which people is chosen or under the pointer. At system zoom the ground goes and the capital, home and colony worlds take a ring in their civ's edge ink and a label (civMapMarks). It also lists each civ's anchor (its capital on screen) for the banners. */

export interface CivSceneInput {
  view: BodyView
  camera: Camera
  at: number
  far: number
  system: number
  /* The selected body and the one under the pointer, by their index in the view, -1 for none. */
  selected: number
  hovered?: number
  galaxies?: readonly Galaxy[]
  /* The sim's own galaxies, for one the page does not track (two that are merging are tracked as one). */
  records?: readonly { key: number; stars: number }[]
  civView?: boolean
  still?: boolean
  /* A world's place on screen at system zoom, from its host star's view index, body id and planet slot. */
  worldAt?: (index: number, slot: number) => { x: number; y: number; r: number } | null
  /* The radius on screen of the plates round a swarmed star, by its view index. */
  plateAt?: (index: number) => number
  /* The radius on screen a body is drawn with, by its view index. */
  discAt?: (index: number) => number
}

export interface CivAnchor {
  civ: number
  x: number
  y: number
  stars: number
  ended: boolean
  /* For a civ in view whose capital is off screen: the anchor sits at the screen's edge toward the capital, and this is the direction to it (radians, screen axes); NaN otherwise. */
  edge: number
  /* Its capital's crown, as the place it takes on screen; null for none. */
  crown: CrownPlate | null
}

type CrownPlate = ReturnType<typeof crownPlate>

/* The crown of an anchor's star in page pixels: no banner may cover it. */
export function crownBox({ crown }: CivAnchor): CrownPlate | undefined {
  return crown === null ? undefined : { x: crown.x * ART_SCALE, y: crown.y * ART_SCALE, w: crown.w * ART_SCALE, h: crown.h * ART_SCALE }
}

export type WorldRole = 'capital' | 'home' | 'colony'

export interface WorldLabel {
  key: string
  civ: number
  x: number
  y: number
  /* The reach of its ring and crown, which no tag covers. */
  r: number
  role: WorldRole
}

const ANCHOR_PAD_PX = 8
/* How far inside the screen's edge an off-screen capital's banner anchors. */
const EDGE_INSET_PX = 8

export class CivMapBuilder {
  readonly scene: CivScene = emptyScene()
  readonly anchors: CivAnchor[] = []
  readonly worlds: WorldLabel[] = []
  readonly inView = new Set<number>()
  seen = false
  rowX = new Float32Array(0)
  rowY = new Float32Array(0)
  /* The systems whose star has plates round it (SwarmIndex.plated). */
  plated: ReadonlySet<number> = new Set()
  /* The trade links in view this scene (indexes into shapes.routes), the only ones trade flow runs on. */
  readonly drawn: number[] = []
  readonly tradeFlow = new TradeFlow()
  private readonly rings = new CivRings()
  private readonly crowns = new CivCrowns()
  /* Whether the scenes settle whole on every tick, as stills and tests need. */
  settled = false
  /* How far the peoples' view and a pick in it have come in, and when that was read. */
  private viewIn = 0
  private chosenIn = 0
  private viewAt = Number.POSITIVE_INFINITY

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

  build(input: CivSceneInput): CivScene {
    const out = this.scene
    const { camera } = input
    out.rings.length = 0
    out.diamonds.length = 0
    out.dots.length = 0
    out.crowns.length = 0
    out.ships.length = 0
    out.lanes.length = 0
    this.anchors.length = 0
    this.worlds.length = 0
    this.drawn.length = 0
    out.at = input.at
    out.pose.x = camera.x
    out.pose.y = camera.screenToWorldY(camera.viewH / 2)
    out.pose.zoom = camera.zoom
    out.stale = this.settled ? 0 : 1
    this.look(input)
    out.held = fillHeld(this, input)
    out.glass.crowned = this.crowns.pick(out.held, { zoom: camera.zoom, alpha: out.glass.crowns, only: this.chosenIn > 0.5 ? out.glass.chosen : -1, sizeOf: (civ) => this.book.civs.get(civ)?.lights ?? 0 })
    this.placeAnchors(input)
    out.shares = this.rings.build(this, input)
    const { trunk } = this.tradeFlow
    const tree = trunk.version
    if (RULES.tradeFlow.shown(input)) {
      addRoutes(this, input)
      this.tradeFlow.add(this, input)
    }
    out.glass.rest = trunk.version !== tree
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

  private look(input: CivSceneInput): void {
    const { glass } = this.scene
    const { zoom } = input.camera
    glass.reach = reachAt(zoom, input.system)
    glass.chosen = civAt(this, input.selected)
    glass.hovered = civAt(this, input.hovered ?? -1)
    glass.flow = this.fx.clock.flow
    glass.crowns = RULES.crowns.alpha(input)
    glass.eased = !this.settled && input.still !== true
    const span = glass.eased && input.at >= this.viewAt ? (input.at - this.viewAt) / FOCUS_S : 1
    this.viewIn = input.civView === true ? Math.min(1, this.viewIn + span) : Math.max(0, this.viewIn - span)
    this.chosenIn = glass.chosen >= 0 ? Math.min(1, this.chosenIn + span) : Math.max(0, this.chosenIn - span)
    this.viewAt = input.at
    this.scene.view = this.viewIn > 0.5
    const quiet = DIM.crowded + (DIM.young - DIM.crowded) * (1 - over(DIM_HELD, this.book.count))
    const full = quiet + (DIM.chosen - quiet) * this.chosenIn
    glass.dim = Math.round((1 - (1 - full) * this.viewIn * over(DIM_ZOOM, zoom) * (1 - input.system)) * DIM_STEPS) / DIM_STEPS
  }

  /* Each civ's anchor: its capital on screen, the edge of the screen toward it while only other stars of it show, or one of those. */
  private placeAnchors(input: CivSceneInput): void {
    const { held } = this.scene
    this.seen = false
    const inside = (k: number): boolean => held.x[k] >= -ANCHOR_PAD_PX && held.y[k] >= -ANCHOR_PAD_PX && held.x[k] <= input.camera.viewW + ANCHOR_PAD_PX && held.y[k] <= input.camera.freeH + ANCHOR_PAD_PX
    for (let from = 0; from < held.n; ) {
      const civ = held.civ[from]
      let to = from
      let first = -1
      let capital = -1
      while (to < held.n && held.civ[to] === civ && (held.flags[to] & HELD.ended) === (held.flags[from] & HELD.ended)) {
        if (inside(to)) {
          first = first < 0 ? to : first
          capital = (held.flags[to] & HELD.capital) !== 0 ? to : capital
        }
        to++
      }
      if (first >= 0 && (held.flags[from] & HELD.ended) === 0) {
        this.seen = true
        const stars = Math.max(1, this.book.civs.get(civ)?.lights ?? 0)
        const at = capital >= 0 ? null : this.edgeAnchor(input, civ, this.shapes.byCiv.get(civ)?.capital ?? -1, stars)
        const k = capital >= 0 ? capital : first
        this.anchors.push(at ?? { civ, x: held.x[k], y: held.y[k] - Math.max(0, held.plate[k] - 1), stars, ended: false, edge: Number.NaN, crown: this.scene.glass.crowned.includes(k) ? this.plateOf(k) : null })
      }
      from = to
    }
    this.endedAnchors(input)
  }

  private plateOf(k: number): CrownPlate {
    const at = crownAt(this.scene.held, k)
    return crownPlate(at.x, at.y)
  }

  /* The radius on screen of the plates round a system's star, 0 with none: the crown, the banner and the seat's rings stand outside them. */
  platesOf(input: CivSceneInput, sys: number): number {
    const index = this.plated.has(sys) ? this.book.indexOfSys.get(sys) : undefined
    return index === undefined ? 0 : (input.plateAt?.(index) ?? 0)
  }

  /* A civ in view whose capital is off screen: its anchor at the screen's edge on the line from the centre to the capital. */
  private edgeAnchor(input: CivSceneInput, civ: number, row: number, stars: number): CivAnchor | null {
    const info = this.book.civs.get(civ)
    const at = row >= 0 && Number.isFinite(this.rowX[row]) ? { x: this.rowX[row], y: this.rowY[row] } : info === undefined ? null : this.screen(input, this.book.capitalSysOf(info), Infinity)
    if (at === null) {
      return null
    }
    const { viewW, freeH, centreY } = input.camera
    const dx = at.x - viewW / 2
    const dy = at.y - centreY
    const reach = Math.min(Math.abs(dx) > 0 ? (viewW / 2 - EDGE_INSET_PX) / Math.abs(dx) : Infinity, Math.abs(dy) > 0 ? (freeH / 2 - EDGE_INSET_PX) / Math.abs(dy) : Infinity)
    if (!Number.isFinite(reach) || reach >= 1) {
      return null
    }
    return { civ, x: viewW / 2 + dx * reach, y: centreY + dy * reach, stars, ended: false, edge: Math.atan2(dy, dx), crown: null }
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
        this.anchors.push({ civ: e.civ, x: p.x, y: p.y, stars: this.book.epitaphs.get(e.civ)?.peak ?? 1, ended: true, edge: Number.NaN, crown: null })
      }
    }
  }
}
