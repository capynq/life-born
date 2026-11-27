import { BAYER4 } from './dither'
import type { Framebuffer } from './framebuffer'
import { MAP_INK } from './civInk'
import { drawMarks, type CivMarks } from './civMarks'
import { PaintLog, StampSnapshot } from './territoryMemo'

export { CROWN, DIAMOND, DOT, LINE, RING, SHIP } from './civMarks'

/* The civ layer's regions (LB-9 C4, LB-124 map A), a pure function of the scene the page built and the framebuffer. Each region is a group of stamps (one per settled light, grouped by civ): its field is the sum of the stamps' kernels, and a cell is inside where the field passes INSIDE, so near lights merge into one shape. A cell inside two groups goes to the stronger; where two civs of different teams meet, the border between them is a contact front. `fill` paints the half-tone fill (under the bodies, or over them in the civilisations view); `over` paints, after the bodies, a one-pixel edge where the owner changes (flashing where it is a front), then the marks. All work is bounded by the stamps' own boxes, and a tick whose stamps stayed put replays the last settle's pixels (`territoryMemo`). */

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
  /* The half-tone share of a region's pixels that take the fill ink. */
  density: number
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
const MAX_GEN = 0xfffffff0
/* Fields are settled per cell; a cell is one pixel while the stamps' boxes are small, else as many pixels as keep the kernel work near FINE_AREA cells, up to MAX_CELL (each pixel keeps its own dither threshold). */
const MAX_CELL = 4
const FINE_AREA = 90000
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
  return { stamps: emptyStamps(), density: 0.5, view: false, flash: 0, fronts: true, shipAlpha: 1, at: 0, pose: { x: 0, y: 0, zoom: 1 }, stale: 0, rings: [], diamonds: [], dots: [], lines: [], crowns: [], ships: [] }
}

export class Territory {
  private owner = new Int32Array(0)
  private best = new Float32Array(0)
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
    this.cell = Math.min(MAX_CELL, Math.max(1, Math.ceil(Math.sqrt(area / FINE_AREA))))
    this.cw = Math.ceil(fb.width / this.cell)
    this.ch = Math.ceil(fb.height / this.cell)
    const size = this.cw * this.ch
    if (this.gen.length < size) {
      this.owner = new Int32Array(size)
      this.best = new Float32Array(size)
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
  }

  private settle(fb: Framebuffer, scene: CivScene): void {
    this.ensure(fb, scene)
    const s = scene.stamps
    let k = 0
    while (k < s.n) {
      let end = k + 1
      while (end < s.n && s.group[end] === s.group[k]) {
        end++
      }
      this.group(s, k, end)
      k = end
    }
  }

  /* One group's field: the sum of its stamps' kernels (1 - d^2/r^2)^2, then its inside cells compete with the groups before it. */
  private group(s: CivStamps, from: number, to: number): void {
    const { acc, accGen, accTouched, cell, cw, ch } = this
    this.accStamp++
    if (this.accStamp >= MAX_GEN) {
      accGen.fill(0)
      this.accStamp = 1
    }
    const ag = this.accStamp
    let n = 0
    for (let k = from; k < to; k++) {
      const r = s.r[k]
      const sx = s.x[k]
      const sy = s.y[k]
      const c0 = Math.max(0, Math.floor((sx - r) / cell))
      const c1 = Math.min(cw - 1, Math.floor((sx + r) / cell))
      const r0 = Math.max(0, Math.floor((sy - r) / cell))
      const r1 = Math.min(ch - 1, Math.floor((sy + r) / cell))
      const inv = 1 / (r * r)
      for (let cy = r0; cy <= r1; cy++) {
        const dy = cy * cell + cell / 2 - sy
        for (let cx = c0; cx <= c1; cx++) {
          const dx = cx * cell + cell / 2 - sx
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
    const { gen, best, owner, touched } = this
    const g = this.stamp
    for (let t = 0; t < n; t++) {
      const c = accTouched[t]
      const v = acc[c]
      if (v < INSIDE) {
        continue
      }
      if (gen[c] !== g) {
        gen[c] = g
        best[c] = v
        owner[c] = from
        touched[this.count++] = c
      } else if (v > best[c]) {
        best[c] = v
        owner[c] = from
      }
    }
  }

  /* Whether the cell next door is held by a live civ of another team: the side between them is a contact front. */
  private frontWith(scene: CivScene, k: number, n: number): boolean {
    if (!scene.fronts || this.gen[n] !== this.stamp) {
      return false
    }
    const s = scene.stamps
    const o = this.owner[n]
    return s.ended[k] === 0 && s.ended[o] === 0 && s.team[o] !== s.team[k]
  }

  private paintFill(fb: Framebuffer, scene: CivScene, c: number): void {
    const s = scene.stamps
    const k = this.owner[c]
    const { cell, cw } = this
    const cx = c % cw
    const cy = (c - cx) / cw
    const w = fb.width
    const pixels = fb.pixels
    const x0 = cx * cell
    const y0 = cy * cell
    const x1 = Math.min(w, x0 + cell)
    const y1 = Math.min(fb.height, y0 + cell)
    const alpha = s.alpha[k]
    const log = this.fillLog
    if (s.ended[k] === 1) {
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          if ((x + 2 * y) % ENDED_STEP === 0 && alpha > BAYER4[(y & 3) * 4 + (x & 3)]) {
            pixels[y * w + x] = MAP_INK.ended
            log.push(y * w + x, MAP_INK.ended, 0)
          }
        }
      }
      return
    }
    const cover = scene.density * alpha
    const ink = s.fill[k]
    const wash = scene.view ? s.wash[k] : 0
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = y * w + x
        if (cover > BAYER4[(y & 3) * 4 + (x & 3)]) {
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

  /* A cell's edge: the side pixels that face a cell of another group or none, as a solid line in its edge ink (dotted grey for an ended civ). A side that faces a civ of another team is a contact front: on alternate beats the alarm ink, between them a light hatch. */
  private paintEdge(fb: Framebuffer, scene: CivScene, c: number): void {
    const s = scene.stamps
    const k = this.owner[c]
    const { cell, cw, ch, gen, owner } = this
    const g = this.stamp
    const cx = c % cw
    const cy = (c - cx) / cw
    const w = fb.width
    const pixels = fb.pixels
    const x0 = cx * cell
    const y0 = cy * cell
    const x1 = Math.min(w, x0 + cell)
    const y1 = Math.min(fb.height, y0 + cell)
    const alpha = s.alpha[k]
    const group = s.group[k]
    const left = cx === 0 || gen[c - 1] !== g || s.group[owner[c - 1]] !== group
    const right = cx === cw - 1 || gen[c + 1] !== g || s.group[owner[c + 1]] !== group
    const up = cy === 0 || gen[c - cw] !== g || s.group[owner[c - cw]] !== group
    const down = cy === ch - 1 || gen[c + cw] !== g || s.group[owner[c + cw]] !== group
    if (!left && !right && !up && !down) {
      return
    }
    const fl = left && cx > 0 && this.frontWith(scene, k, c - 1)
    const fr = right && cx < cw - 1 && this.frontWith(scene, k, c + 1)
    const fu = up && cy > 0 && this.frontWith(scene, k, c - cw)
    const fd = down && cy < ch - 1 && this.frontWith(scene, k, c + cw)
    const ended = s.ended[k] === 1
    const ink = ended ? MAP_INK.endedEdge : s.edge[k]
    const log = this.edgeLog
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const onFront = (fl && x === x0) || (fr && x === x1 - 1) || (fu && y === y0) || (fd && y === y1 - 1)
        const side = onFront || (left && x === x0) || (right && x === x1 - 1) || (up && y === y0) || (down && y === y1 - 1)
        if (!side || alpha <= BAYER4[(y & 3) * 4 + (x & 3)]) {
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
  }
}
