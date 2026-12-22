import type { Framebuffer } from '../framebuffer'
import { Drift } from './drift'
import { BANDS, CORE_REACH_PX, CREEP_PX, PAD, PLATE_REACH, RIM_PX, SAME_ZOOM } from './glass.constants'
import { HELD, type HeldStars } from './held'
import { ROLE, ROLE_MASK, ROLE_SHIFT, type Panes } from './panes'

/* The settled ground (LB-133): every pixel within reach of a held star belongs to the side whose star is nearest. Cells are pixels of a lattice that stands still in the world and reaches PAD past the view: a pan slides it whole, and what a long pan lays bare settles on that same tick, as the whole view does at a new scale, where every edge moves. Live, one band of rows settles a tick, more the faster the stars move and all of them on a fast clock, so an edge follows its two stars closely and is always one clean line: a cell that waits, or that keeps its people a little longer, leaves scraps behind moving stars. With `beat` 0 (tests, stills) all of it settles on every tick. */

export interface GroundPose {
  /* Where the world's origin falls on screen, and the scale. */
  x: number
  y: number
  zoom: number
  reach: number
  beat: number
  /* Settle nothing on this tick unless the stars race. */
  rest: boolean
}

/* The cells a settle works on: rows [top, bottom) of columns [left, right). */
interface Cells {
  top: number
  bottom: number
  left: number
  right: number
}

const STILL: readonly Cells[] = []

export class Ground {
  private w = 0
  private h = 0
  /* The side each cell shows, and what the paint reads (side and role, 0 for none). */
  private own = new Uint16Array(0)
  code = new Uint16Array(0)
  private dist = new Float32Array(0)
  private sides = new Uint16Array(0)
  /* The lattice's place: where the world's origin falls on it, in whole cells past PAD, and its scale. */
  private ox = 0
  private oy = 0
  private zoom = 0
  private band = 0
  /* At a new scale only the view has settled: the rest is due once the scale stands. */
  private owed = false
  private readonly drift = new Drift()
  /* What the held stars looked like, and the bands settled since it changed. */
  private print = Number.NaN
  private settled = 0
  settles = 0

  settle(fb: Framebuffer, held: HeldStars, panes: Panes, pose: GroundPose): void {
    const whole = pose.beat <= 0 || panes.renew()
    const fresh = this.place(fb, pose)
    this.readSides(held, panes)
    const shift = this.drift.step(held, pose.x, pose.y, pose.zoom)
    if (whole || (this.owed && fresh !== null)) {
      this.print = Number.NaN
      this.owed = false
      this.pass(held, pose, { top: 0, bottom: this.h, left: 0, right: this.w })
      this.roles(panes, 0, this.h)
      return
    }
    const { left, top } = this.seen(pose)
    if (fresh === null) {
      this.owed = true
      this.pass(held, pose, { top: top - RIM_PX, bottom: top + fb.height + RIM_PX, left: left - RIM_PX, right: left + fb.width + RIM_PX })
      this.roles(panes, top, top + fb.height, left, left + fb.width)
      return
    }
    if (fresh.length > 0) {
      this.print = Number.NaN
      for (const strip of fresh) {
        this.pass(held, pose, strip)
      }
      this.roles(panes, 0, this.h)
    }
    if (this.quiet(held, pose)) {
      return
    }
    const bands = Math.max(1, Math.min(BANDS, Math.ceil(shift / CREEP_PX)))
    if (bands === BANDS) {
      this.pass(held, pose, { top: top - RIM_PX, bottom: top + fb.height + RIM_PX, left: 0, right: this.w })
      this.roles(panes, top, top + fb.height, left, left + fb.width)
      return
    }
    const rows = Math.ceil(this.h / BANDS)
    for (let k = 0; k < bands && !pose.rest; k++) {
      const from = this.band * rows
      const to = Math.min(this.h, from + rows)
      this.pass(held, pose, { top: from, bottom: to, left: 0, right: this.w })
      this.roles(panes, Math.max(0, from - 1), Math.min(this.h, to + 1))
      this.band = (this.band + 1) % BANDS
      this.settled++
    }
  }

  /* Lays the panes over the art; `covered` marks the pixels no pane may cover. */
  paint(fb: Framebuffer, panes: Panes, pose: GroundPose, covered: Uint8Array | null): void {
    const { width, height, pixels } = fb
    const { w, code } = this
    const { table, glow, glows } = panes
    const { left, top } = this.seen(pose)
    for (let y = 0; y < height; y++) {
      let i = y * width
      let j = (y + top) * w + left
      for (const end = i + width; i < end; i++, j++) {
        let c = code[j]
        if (glow && glows[c >> ROLE_SHIFT] === 1 && (c & ROLE_MASK) === ROLE.pane && this.atRim(j)) {
          c |= ROLE.rim
        }
        if (c !== 0 && (covered === null || covered[i] === 0)) {
          pixels[i] = table[(c << 8) | pixels[i]]
        }
      }
    }
  }

  /* Whether another side, or none, lies within RIM_PX of a cell. */
  private atRim(j: number): boolean {
    const { w, own } = this
    const side = own[j]
    const d = RIM_PX * w
    return own[j - RIM_PX] !== side || own[j + RIM_PX] !== side || own[j - d] !== side || own[j + d] !== side
  }

  /* The cell under the view's top left corner. */
  private seen(pose: GroundPose): { left: number; top: number } {
    return { left: PAD - Math.round(pose.x) + this.ox, top: PAD - Math.round(pose.y) + this.oy }
  }

  /* Puts the lattice under the view: as it was, or slid along after a long pan. Returns the strips the slide laid bare, null when all of it must settle: at a new size or scale, or when too little of it would be left. */
  private place(fb: Framebuffer, pose: GroundPose): readonly Cells[] | null {
    const w = fb.width + 2 * PAD
    const h = fb.height + 2 * PAD
    const x = Math.round(pose.x)
    const y = Math.round(pose.y)
    const dx = x - this.ox
    const dy = y - this.oy
    if (w !== this.w || h !== this.h) {
      this.w = w
      this.h = h
      this.own = new Uint16Array(w * h)
      this.code = new Uint16Array(w * h)
      this.dist = new Float32Array(w * h)
    } else if (Math.abs(pose.zoom / this.zoom - 1) <= SAME_ZOOM) {
      if (Math.abs(dx) <= PAD - RIM_PX && Math.abs(dy) <= PAD - RIM_PX) {
        return STILL
      }
      if (Math.abs(dx) < w / 2 && Math.abs(dy) < h / 2) {
        return this.slide(dx, dy)
      }
    }
    this.ox = x
    this.oy = y
    this.zoom = pose.zoom
    return null
  }

  /* Moves every cell by whole cells to stay under the view, and returns the rows and the columns that came in bare. */
  private slide(dx: number, dy: number): Cells[] {
    const { w, h, own } = this
    const top = Math.max(0, dy)
    const bottom = h + Math.min(0, dy)
    const left = Math.max(0, dx)
    const right = w + Math.min(0, dx)
    for (let k = 0; k < bottom - top; k++) {
      const y = dy > 0 ? bottom - 1 - k : top + k
      const from = (y - dy) * w - dx
      own.copyWithin(y * w + left, from + left, from + right)
    }
    this.ox += dx
    this.oy += dy
    return [
      { top: 0, bottom: top, left: 0, right: w },
      { top: bottom, bottom: h, left: 0, right: w },
      { top, bottom, left: 0, right: left },
      { top, bottom, left: right, right: w },
    ]
  }

  private readSides(held: HeldStars, panes: Panes): void {
    if (this.sides.length < held.n) {
      this.sides = new Uint16Array(Math.max(held.n, this.sides.length * 2, 64))
    }
    for (let k = 0; k < held.n; k++) {
      this.sides[k] = panes.sideOf(held, k)
    }
  }

  /* True once every band has settled since the held stars last moved on the lattice or changed: nothing is left to settle. */
  private quiet(held: HeldStars, pose: GroundPose): boolean {
    let print = held.n * 31 + pose.reach
    for (let k = 0; k < held.n; k++) {
      print = (print * 1.000001 + Math.round((held.x[k] - pose.x) * 4) * 0.618 + Math.round((held.y[k] - pose.y) * 4) * 1.414 + this.sides[k] + held.grown[k] + Math.round(held.core[k] * 8) * 2.236 + Math.round(held.plate[k] * 8) * 1.732) % 1e12
    }
    if (print !== this.print) {
      this.print = print
      this.settled = 0
    }
    return this.settled >= BANDS
  }

  /* The side whose star is nearest, for every one of the cells. The coast is stamped round whole pixels, but nearness is exact: stars that drift together round at different moments, and the edge between them would twitch. */
  private pass(held: HeldStars, pose: GroundPose, { top, bottom, left, right }: Cells): void {
    const from = Math.max(0, top)
    const to = Math.min(this.h, bottom)
    if (from >= to || left >= right) {
      return
    }
    const { w, dist, own, sides } = this
    this.settles++
    if (right - left === w) {
      own.fill(0, from * w, to * w)
      dist.fill(Infinity, from * w, to * w)
    } else {
      for (let y = from; y < to; y++) {
        own.fill(0, y * w + left, y * w + right)
        dist.fill(Infinity, y * w + left, y * w + right)
      }
    }
    const ox = this.ox + PAD - pose.x
    const oy = this.oy + PAD - pose.y
    for (let k = 0; k < held.n; k++) {
      const grown = held.grown[k]
      const R = Math.max(Math.min(1, pose.reach) * (held.core[k] + CORE_REACH_PX), pose.reach + held.plate[k] * PLATE_REACH) * grown
      if (R < 0.7) {
        continue
      }
      const fx = held.x[k] + ox
      const fy = held.y[k] + oy
      const cx = Math.round(fx)
      const cy = Math.round(fy)
      const n = Math.ceil(R)
      const y0 = Math.max(from, cy - n)
      const y1 = Math.min(to - 1, cy + n)
      const rr = (R + 0.3) ** 2
      if (cx + n < left || cx - n >= right) {
        continue
      }
      const side = sides[k]
      const ended = (held.flags[k] & HELD.ended) !== 0
      for (let y = y0; y <= y1; y++) {
        const dy = y - cy
        const half = Math.floor(Math.sqrt(Math.max(0, rr - dy * dy)))
        const up = (y - fy) * (y - fy)
        const x1 = Math.min(right - 1, cx + half)
        const row = y * w
        for (let x = Math.max(left, cx - half); x <= x1; x++) {
          const d = (x - fx) * (x - fx) + up
          const j = row + x
          if (d < dist[j] && (!ended || own[j] === 0 || own[j] === side)) {
            dist[j] = d
            own[j] = side
          }
        }
      }
    }
  }

  /* What each cell of rows [from, to) and columns [x0, x1) is on its side: open pane, coast, or the line where two sides meet. */
  private roles(panes: Panes, from: number, to: number, x0 = 0, x1 = this.w): void {
    const { w, h, own, code } = this
    for (let y = from; y < to; y++) {
      const row = y * w
      const above = y > 0 ? w : 0
      const below = y < h - 1 ? w : 0
      let l = 0
      let side = own[row + Math.max(0, x0 - 1)]
      let r = own[row + x0]
      for (let x = x0; x < x1; x++) {
        const j = row + x
        l = side
        side = r
        r = x < w - 1 ? own[j + 1] : side
        if (side === 0) {
          code[j] = 0
          continue
        }
        const u = own[j - above]
        const d = own[j + below]
        if (l === side && r === side && u === side && d === side) {
          code[j] = side << ROLE_SHIFT
          continue
        }
        code[j] = (side << ROLE_SHIFT) | (l === 0 || r === 0 || u === 0 || d === 0 ? ROLE.coast : meets(panes, side, l, r, u, d))
      }
    }
  }
}

/* A line one pixel wide where two sides meet: a frame is each side's own; a seam or a front lies on one side only. */
function meets(panes: Panes, side: number, l: number, r: number, u: number, d: number): number {
  const right = r === side ? ROLE.pane : panes.between(side, r)
  const down = d === side ? ROLE.pane : panes.between(side, d)
  const line = Math.max(right, down)
  if (line >= ROLE.seam) {
    return line
  }
  const left = l === side ? ROLE.pane : panes.between(side, l)
  const up = u === side ? ROLE.pane : panes.between(side, u)
  return line === ROLE.border || left === ROLE.border || up === ROLE.border ? ROLE.border : ROLE.beside
}
