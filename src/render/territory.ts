import { BAYER4 } from './dither'
import type { Framebuffer } from './framebuffer'
import { MAP_INK } from './civInk'
import { C } from './palette'
import { PAIR_HOLD, StripePairs } from './territoryPairs'
import { drawMarks, type CivMarks } from './civMarks'
import { PaintLog, StampSnapshot } from './territoryMemo'

export { CROWN, DIAMOND, DOT, LINE, RING, SHIP } from './civMarks'

/* The civ layer's regions (LB-9 C4, LB-124 map A), a pure function of the scene the page built and the framebuffer. The stamps (one per settled light, each civ's in one run) sum to one field per civ and a total. A cell is settled ground where the total passes INSIDE, so near lights of any civ merge into one shape. It is a civ's own where that civ clearly leads (OWN_SHARE of the total and at least OWN_FIELD, or no other civ's light reaches it); elsewhere it is shared ground (map6: in a crowded galaxy the civs are interleaved star by star, so own regions there would be false). An ended civ's stamps claim only unsettled cells. Where two own regions of different teams meet, the border is a contact front. Cells sit on a lattice fixed in the world, so shapes do not crawl while the camera pans. `fill` paints the half-tone fill (under the bodies, or over them in the civilisations view); `over` paints, after the bodies, a one-pixel edge where the label changes (flashing where it is a front), a dark line outside where settled ground ends, then the marks. All work is bounded by the stamps' own boxes, and a tick whose stamps stayed put replays the last settle's pixels (`territoryMemo`). */

export interface CivStamps {
  n: number
  x: Float32Array
  y: Float32Array
  /* The kernel's reach in pixels; a lone stamp's region has a radius of INNER_SHARE of it. */
  r: Float32Array
  group: Int32Array
  team: Int32Array
  fill: Uint8Array
  wash: Uint8Array
  edge: Uint8Array
  alpha: Float32Array
  ended: Uint8Array
}

export interface CivScene extends CivMarks {
  stamps: CivStamps
  /* The half-tone share of a region's pixels that take the fill ink, and of shared ground's. */
  density: number
  sharedDensity: number
  /* Shared ground in stripes of its two strongest civs' inks (the civilisations view at galaxy zoom), or plain grey under the star pips (closer in). */
  stripes: boolean
  /* The default view at galaxy zoom: shared ground draws nothing, so the stars stay the picture; only ground a civ clearly holds shows. */
  quiet: boolean
  /* The civilisations view: the empty pixels of a region take the wash ink, and the fill draws over the bodies. */
  view: boolean
  /* The fronts' flash phase (0 or 1), and whether fronts are drawn at all. */
  flash: number
  fronts: boolean
  shipAlpha: number
  /* For the replay (territoryMemo): the wall time, the camera pose, and for how many seconds a settle may stand while the camera holds still though lights came or went (0: never). */
  at: number
  pose: { x: number; y: number; zoom: number }
  stale: number
}

const INSIDE = 0.5
export const INNER_SHARE = Math.sqrt(1 - Math.sqrt(INSIDE))
/* A civ owns a cell outright when its field is this share of the total and at least OWN_FIELD (a few of its lights close by), or when other civs' fields there sum under ALONE. */
const OWN_SHARE = 0.7
const OWN_FIELD = 2
const ALONE = 0.1
/* A civ's own region meets shared ground where another team's field passes this: a contact front. */
const FRONT_FIELD = 0.5
const OWN = 1
const SHARED = 2
const ENDED = 3
const SHARED_LABEL = -2
/* Shared ground's stripes: diagonal bands STRIPE pixels wide, fixed to the world. */
const STRIPE = 3
const MAX_GEN = 0xfffffff0
/* Fields are settled per cell; a cell is one pixel while the stamps' boxes are small, else as many pixels as keep the kernel work near FINE_AREA cells, up to MAX_CELL (each pixel keeps its own dither threshold). */
const MAX_CELL = 4
const FINE_AREA = 30000
const ENDED_STEP = 5
const BACKGROUND_MAX = 4

export function emptyStamps(): CivStamps {
  return { n: 0, x: new Float32Array(0), y: new Float32Array(0), r: new Float32Array(0), group: new Int32Array(0), team: new Int32Array(0), fill: new Uint8Array(0), wash: new Uint8Array(0), edge: new Uint8Array(0), alpha: new Float32Array(0), ended: new Uint8Array(0) }
}

export function growStamps(s: CivStamps, n: number): CivStamps {
  if (s.x.length >= n) {
    return s
  }
  const size = Math.max(n, s.x.length * 2, 64)
  return { n: s.n, x: new Float32Array(size), y: new Float32Array(size), r: new Float32Array(size), group: new Int32Array(size), team: new Int32Array(size), fill: new Uint8Array(size), wash: new Uint8Array(size), edge: new Uint8Array(size), alpha: new Float32Array(size), ended: new Uint8Array(size) }
}

export function emptyScene(): CivScene {
  return { stamps: emptyStamps(), density: 0.5, sharedDensity: 0.25, stripes: true, quiet: false, view: false, flash: 0, fronts: true, shipAlpha: 1, at: 0, pose: { x: 0, y: 0, zoom: 1 }, stale: 0, pips: [], rings: [], diamonds: [], dots: [], lines: [], crowns: [], ships: [] }
}

export class Territory {
  private owner = new Int32Array(0)
  private best = new Float32Array(0)
  private total = new Float32Array(0)
  /* The strongest field of a team other than the leader's, and the stamp that leads that team's field (-1 for none). */
  private rival = new Float32Array(0)
  private second = new Int32Array(0)
  /* The fields the lead and the second place are judged by: a team the cell's stripes showed last settle counts PAIR_HOLD times. */
  private bestScore = new Float32Array(0)
  private rivalScore = new Float32Array(0)
  private readonly pairs = new StripePairs()
  private kind = new Uint8Array(0)
  /* What each settled cell shows: SHARED_LABEL on shared ground, else its owner's group. */
  private label = new Int32Array(0)
  private gen = new Uint32Array(0)
  private touched = new Int32Array(0)
  private acc = new Float32Array(0)
  private accGen = new Uint32Array(0)
  private accTouched = new Int32Array(0)
  private stamp = 0
  private accStamp = 0
  private count = 0
  private cell = 1
  private cw = 0
  private ch = 0
  /* The lattice's offset in whole pixels: cell (cx, cy) spans pixels from ox + cx * cell, oy + cy * cell; ox and oy are in (-cell, 0]. */
  private ox = 0
  private oy = 0
  /* Where world x = 0 and y = 0 fall on screen, in whole pixels: the stripes' phase. */
  private ax = 0
  private ay = 0
  /* The sub-pixel rest of that rounding: stamps are moved back by it, so the fields are sampled at the same world points however the camera pans. */
  private rx = 0
  private ry = 0
  private readonly fillLog = new PaintLog()
  private readonly edgeLog = new PaintLog()
  private readonly snapshot = new StampSnapshot()
  private replay = false

  /* Settles the regions and paints their fill; `over` reads what this left. */
  fill(fb: Framebuffer, scene: CivScene): void {
    this.count = 0
    this.replay = false
    if (scene.stamps.n === 0) {
      this.snapshot.forget()
      return
    }
    if (this.snapshot.same(scene, fb.width, fb.height, this.cell)) {
      this.replay = true
      this.fillLog.replayFill(fb.pixels, BACKGROUND_MAX)
      return
    }
    this.settle(fb, scene)
    this.fillLog.clear()
    this.edgeLog.clear()
    for (let t = 0; t < this.count; t++) {
      this.paintFill(fb, scene, this.touched[t])
    }
    this.snapshot.take(scene, fb.width, fb.height)
  }

  over(fb: Framebuffer, scene: CivScene): void {
    if (this.replay) {
      this.edgeLog.replayEdge(fb.pixels, scene.flash)
    } else {
      for (let t = 0; t < this.count; t++) {
        this.paintEdge(fb, scene, this.touched[t])
      }
    }
    drawMarks(fb, scene, scene.shipAlpha)
  }

  draw(fb: Framebuffer, scene: CivScene): void {
    this.fill(fb, scene)
    this.over(fb, scene)
  }

  private ensure(fb: Framebuffer, scene: CivScene): void {
    const s = scene.stamps
    let area = 0
    for (let k = 0; k < s.n; k++) {
      area += 4 * s.r[k] * s.r[k]
    }
    const cell = Math.min(MAX_CELL, Math.max(1, Math.ceil(Math.sqrt(area / FINE_AREA))))
    this.cell = cell
    const p = scene.pose
    const exactX = fb.width / 2 - p.x * p.zoom
    const exactY = fb.height / 2 - p.y * p.zoom
    this.ax = Number.isFinite(exactX) ? Math.round(exactX) : 0
    this.ay = Number.isFinite(exactY) ? Math.round(exactY) : 0
    this.rx = Number.isFinite(exactX) ? exactX - this.ax : 0
    this.ry = Number.isFinite(exactY) ? exactY - this.ay : 0
    this.ox = this.ax - cell * Math.ceil(this.ax / cell)
    this.oy = this.ay - cell * Math.ceil(this.ay / cell)
    this.cw = Math.ceil((fb.width - this.ox) / cell)
    this.ch = Math.ceil((fb.height - this.oy) / cell)
    const size = this.cw * this.ch
    if (this.gen.length < size) {
      this.owner = new Int32Array(size)
      this.best = new Float32Array(size)
      this.total = new Float32Array(size)
      this.rival = new Float32Array(size)
      this.second = new Int32Array(size)
      this.bestScore = new Float32Array(size)
      this.rivalScore = new Float32Array(size)
      this.kind = new Uint8Array(size)
      this.label = new Int32Array(size)
      this.gen = new Uint32Array(size)
      this.touched = new Int32Array(size)
      this.acc = new Float32Array(size)
      this.accGen = new Uint32Array(size)
      this.accTouched = new Int32Array(size)
      this.stamp = 0
      this.accStamp = 0
    }
    this.stamp++
    if (this.stamp >= MAX_GEN) {
      this.gen.fill(0)
      this.stamp = 1
    }
    this.pairs.begin(cell, p.zoom, Math.ceil(this.ax / cell), Math.ceil(this.ay / cell), this.cw, this.ch, scene.stripes)
  }

  private settle(fb: Framebuffer, scene: CivScene): void {
    this.ensure(fb, scene)
    const s = scene.stamps
    this.runs(s, false)
    this.classify(s)
    this.runs(s, true)
  }

  private runs(s: CivStamps, ended: boolean): void {
    let k = 0
    while (k < s.n) {
      let end = k + 1
      while (end < s.n && s.group[end] === s.group[k]) {
        end++
      }
      if ((s.ended[k] === 1) === ended) {
        this.group(s, k, end, ended)
      }
      k = end
    }
  }

  /* Settled ground, and on it each cell's class: a civ's own where it clearly leads, else shared. Cells under INSIDE drop out of the touched list. */
  private classify(s: CivStamps): void {
    const { total, best, kind, touched, gen, label, owner } = this
    let n = 0
    for (let t = 0; t < this.count; t++) {
      const c = touched[t]
      const all = total[c]
      if (all < INSIDE) {
        gen[c] = 0
        continue
      }
      const lead = best[c]
      const own = (lead >= OWN_SHARE * all && lead >= OWN_FIELD) || all - lead < ALONE
      kind[c] = own ? OWN : SHARED
      label[c] = own ? s.group[owner[c]] : SHARED_LABEL
      touched[n++] = c
    }
    this.count = n
  }

  /* One group's field: the sum of its stamps' kernels (1 - d^2/r^2)^2. A live civ's field adds to the total and competes for the lead; an ended civ's claims only cells no live civ settled. */
  private group(s: CivStamps, from: number, to: number, ended: boolean): void {
    const { acc, accGen, accTouched, cell, cw, ch, ox, oy, rx, ry } = this
    this.accStamp++
    if (this.accStamp >= MAX_GEN) {
      accGen.fill(0)
      this.accStamp = 1
    }
    const ag = this.accStamp
    let n = 0
    for (let k = from; k < to; k++) {
      const r = s.r[k]
      const sx = s.x[k] - rx
      const sy = s.y[k] - ry
      const c0 = Math.max(0, Math.floor((sx - r - ox) / cell))
      const c1 = Math.min(cw - 1, Math.floor((sx + r - ox) / cell))
      const r0 = Math.max(0, Math.floor((sy - r - oy) / cell))
      const r1 = Math.min(ch - 1, Math.floor((sy + r - oy) / cell))
      const inv = 1 / (r * r)
      for (let cy = r0; cy <= r1; cy++) {
        const dy = oy + cy * cell + cell / 2 - sy
        for (let cx = c0; cx <= c1; cx++) {
          const dx = ox + cx * cell + cell / 2 - sx
          const q = 1 - (dx * dx + dy * dy) * inv
          if (q <= 0) {
            continue
          }
          const c = cy * cw + cx
          if (accGen[c] !== ag) {
            accGen[c] = ag
            acc[c] = 0
            accTouched[n++] = c
          }
          acc[c] += q * q
        }
      }
    }
    const { gen, best, owner, touched, total, kind, rival, second, bestScore, rivalScore, pairs } = this
    const g = this.stamp
    const team = s.team[from]
    for (let t = 0; t < n; t++) {
      const c = accTouched[t]
      const v = acc[c]
      if (ended) {
        if (v >= INSIDE && gen[c] !== g) {
          gen[c] = g
          kind[c] = ENDED
          owner[c] = from
          this.label[c] = s.group[from]
          touched[this.count++] = c
        }
        continue
      }
      const w = pairs.holds(c, team) ? v * PAIR_HOLD : v
      if (gen[c] !== g) {
        gen[c] = g
        best[c] = v
        bestScore[c] = w
        total[c] = v
        rival[c] = 0
        rivalScore[c] = 0
        second[c] = -1
        owner[c] = from
        touched[this.count++] = c
        continue
      }
      total[c] += v
      const same = s.team[owner[c]] === team
      if (w > bestScore[c]) {
        if (!same) {
          rival[c] = best[c]
          rivalScore[c] = bestScore[c]
          second[c] = owner[c]
        }
        best[c] = v
        bestScore[c] = w
        owner[c] = from
      } else if (!same && w > rivalScore[c]) {
        rival[c] = v
        rivalScore[c] = w
        second[c] = from
      }
    }
  }

  /* What a cell shows: -1 outside, SHARED_LABEL on shared ground, else its owner's group. */
  private labelOf(c: number): number {
    return this.gen[c] === this.stamp ? this.label[c] : -1
  }

  /* Whether this civ's own cell, where it holds at least OWN_FIELD, faces another team's ground: its own region, or shared ground where another team's field passes FRONT_FIELD. The side between them is a contact front. */
  private frontWith(scene: CivScene, c: number, n: number): boolean {
    if (!scene.fronts || this.gen[n] !== this.stamp || this.kind[c] !== OWN || this.best[c] < OWN_FIELD) {
      return false
    }
    const s = scene.stamps
    const team = s.team[this.owner[c]]
    const other = s.team[this.owner[n]] !== team
    if (this.kind[n] === OWN) {
      return other
    }
    return this.kind[n] === SHARED && (other ? this.best[n] : this.rival[n]) >= FRONT_FIELD
  }

  private paintFill(fb: Framebuffer, scene: CivScene, c: number): void {
    const s = scene.stamps
    const k = this.owner[c]
    const { cell, cw } = this
    const cx = c % cw
    const cy = (c - cx) / cw
    const w = fb.width
    const pixels = fb.pixels
    const x0 = Math.max(0, this.ox + cx * cell)
    const y0 = Math.max(0, this.oy + cy * cell)
    const x1 = Math.min(w, this.ox + (cx + 1) * cell)
    const y1 = Math.min(fb.height, this.oy + (cy + 1) * cell)
    const alpha = s.alpha[k]
    const log = this.fillLog
    if (this.kind[c] === ENDED) {
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          if ((x + 2 * y) % ENDED_STEP === 0 && alpha > BAYER4[((y - this.ay) & 3) * 4 + ((x - this.ax) & 3)]) {
            pixels[y * w + x] = MAP_INK.ended
            log.push(y * w + x, MAP_INK.ended, 0)
          }
        }
      }
      return
    }
    const shared = this.kind[c] === SHARED
    if (shared && scene.quiet) {
      return
    }
    const cover = (shared ? scene.sharedDensity : scene.density) * alpha
    const j = this.second[c]
    const striped = shared && scene.stripes && j >= 0
    const lowFirst = striped && s.team[j] < s.team[k]
    const low = lowFirst ? s.fill[j] : s.fill[k]
    const high = lowFirst ? s.fill[k] : s.fill[j]
    if (striped) {
      this.pairs.keep(c, lowFirst ? s.team[j] : s.team[k], lowFirst ? s.team[k] : s.team[j])
    }
    const flat = shared ? MAP_INK.shared : s.fill[k]
    const wash = scene.view ? (shared ? MAP_INK.sharedWash : s.wash[k]) : 0
    const period = 2 * STRIPE
    for (let y = y0; y < y1; y++) {
      let phase = (((x0 - this.ax + y - this.ay) % period) + period) % period
      for (let x = x0; x < x1; x++, phase = phase === period - 1 ? 0 : phase + 1) {
        const i = y * w + x
        if (cover > BAYER4[((y - this.ay) & 3) * 4 + ((x - this.ax) & 3)]) {
          const ink = striped ? (phase < STRIPE ? low : high) : flat
          pixels[i] = ink
          log.push(i, ink, 0)
        } else if (wash !== 0 && alpha > 0.5) {
          log.push(i, wash, 1)
          if (pixels[i] <= BACKGROUND_MAX) {
            pixels[i] = wash
          }
        }
      }
    }
  }

  /* A cell's edge: the side pixels that face a cell of another label, as a solid line in its edge ink (the shared ink on shared ground, dotted grey for an ended civ), and a dark line on the outside where settled ground ends, so the edge holds over a bright core. A side that faces another team's own region is a contact front: on alternate beats the alarm ink, between them a light hatch. A side at the screen's edge draws nothing. */
  private paintEdge(fb: Framebuffer, scene: CivScene, c: number): void {
    const s = scene.stamps
    const { cell, cw, ch } = this
    const cx = c % cw
    const cy = (c - cx) / cw
    const label = this.labelOf(c)
    if (label === SHARED_LABEL && scene.quiet) {
      return
    }
    const nl = cx > 0 ? this.labelOf(c - 1) : label
    const nr = cx < cw - 1 ? this.labelOf(c + 1) : label
    const nu = cy > 0 ? this.labelOf(c - cw) : label
    const nd = cy < ch - 1 ? this.labelOf(c + cw) : label
    if (nl === label && nr === label && nu === label && nd === label) {
      return
    }
    const w = fb.width
    const h = fb.height
    const pixels = fb.pixels
    const left = this.ox + cx * cell
    const top = this.oy + cy * cell
    const right = left + cell - 1
    const bottom = top + cell - 1
    const x0 = Math.max(0, left)
    const y0 = Math.max(0, top)
    const x1 = Math.min(w, right + 1)
    const y1 = Math.min(h, bottom + 1)
    const fl = nl !== label && this.frontWith(scene, c, c - 1)
    const fr = nr !== label && this.frontWith(scene, c, c + 1)
    const fu = nu !== label && this.frontWith(scene, c, c - cw)
    const fd = nd !== label && this.frontWith(scene, c, c + cw)
    const k = this.owner[c]
    const alpha = s.alpha[k]
    const kind = this.kind[c]
    const ended = kind === ENDED
    const ink = ended ? MAP_INK.endedEdge : kind === SHARED ? MAP_INK.sharedEdge : s.edge[k]
    const log = this.edgeLog
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const onFront = (fl && x === left) || (fr && x === right) || (fu && y === top) || (fd && y === bottom)
        const side = onFront || (nl !== label && x === left) || (nr !== label && x === right) || (nu !== label && y === top) || (nd !== label && y === bottom)
        if (!side || alpha <= BAYER4[((y - this.ay) & 3) * 4 + ((x - this.ax) & 3)]) {
          continue
        }
        const i = y * w + x
        if (onFront) {
          const lit = (x + y) % 3 === 0 ? MAP_INK.hatch : MAP_INK.front
          pixels[i] = scene.flash === 1 ? lit : MAP_INK.hatch
          log.push(i, MAP_INK.hatch, lit)
        } else if (!ended || ((x + y) & 1) === 0) {
          pixels[i] = ink
          log.push(i, ink, ink)
        }
      }
    }
    if (ended) {
      return
    }
    for (let y = y0; y < y1; y++) {
      if (nl === -1) {
        this.dark(fb, left - 1, y, alpha)
      }
      if (nr === -1) {
        this.dark(fb, right + 1, y, alpha)
      }
    }
    for (let x = x0; x < x1; x++) {
      if (nu === -1) {
        this.dark(fb, x, top - 1, alpha)
      }
      if (nd === -1) {
        this.dark(fb, x, bottom + 1, alpha)
      }
    }
  }

  private dark(fb: Framebuffer, x: number, y: number, alpha: number): void {
    if (x >= 0 && y >= 0 && x < fb.width && y < fb.height && alpha > BAYER4[((y - this.ay) & 3) * 4 + ((x - this.ax) & 3)]) {
      fb.pixels[y * fb.width + x] = C.void
      this.edgeLog.push(y * fb.width + x, C.void, C.void)
    }
  }
}
