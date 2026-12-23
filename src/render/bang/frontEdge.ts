import { clamp01, smoothstep } from '../bangFx'
import { FRONT, HALO, THROWN } from './bang.constants'
import type { BangRoll } from './bangRoll'
import { TWIN } from './bangRoll.constants'
import type { BangMoment } from './bangTime'
import { NODE_PX, type BangView } from './bangView'
import { read } from './tileRead'

const TURN_STEPS = 1024

/* A direction as a number from 0 to 1 round the circle, without an arctangent; it runs a little uneven, the same both ways. */
function turnOf(x: number, y: number): number {
  const p = x / (Math.abs(x) + Math.abs(y))
  return (y < 0 ? 3 + p : 1 - p) / 4
}

/* The torn edge of opening space. Its shape is fixed to its own size, so fingers grow with it and never ring it evenly. */
export class FrontEdge {
  cover = 0
  cool = 0
  halo = 0
  /* Nothing here nor at the nodes next to it. */
  empty = false
  private readonly by: number
  private readonly twinX: number
  private readonly twinY: number
  private readonly twin: number
  private readonly first: Float32Array
  private readonly second: Float32Array | null
  private readonly inside: number
  private readonly margin: number
  private readonly m: BangMoment
  private readonly roll: BangRoll
  private readonly smooth: Float32Array

  constructor(view: BangView, m: BangMoment, roll: BangRoll, smooth: Float32Array) {
    this.m = m
    this.roll = roll
    this.smooth = smooth
    this.by = 1 / Math.max(1e-3, m.front * view.box)
    this.margin = NODE_PX * 3 * this.by
    const side = roll.axis + 1.2 + 2.6 * roll.salts[22]
    this.twinX = Math.cos(side) * TWIN.away
    this.twinY = Math.sin(side) * TWIN.away
    this.twin = roll.rare.has('twin') ? TWIN.size * smoothstep(TWIN.lateS, TWIN.lateS + 0.5, m.t) : 0
    this.first = this.reaches(0)
    this.second = this.twin > 0 ? this.reaches(0.37) : null
    this.inside = (this.first.reduce((a, b) => Math.min(a, b)) + m.gone * FRONT.sure - FRONT.fringe - FRONT.slack) / (1 + FRONT.slack)
  }

  /* Whether all the view lies so far inside that the edge changes nothing in it. */
  clears(view: BangView): boolean {
    const x = Math.max(view.ox, view.w + NODE_PX - view.ox)
    const y = Math.max(view.oy, view.h + NODE_PX - view.oy)
    return Math.hypot(x, y) * this.by < this.inside
  }

  /* How far a torn ball reaches each way, in its own radii. */
  private reaches(salt: number): Float32Array {
    const { roll, smooth, m } = this
    const s = roll.salts
    const drift = m.t * FRONT.drift
    const out = new Float32Array(TURN_STEPS + 1)
    const axisX = Math.cos(roll.axis)
    const axisY = Math.sin(roll.axis)
    for (let k = 0; k <= TURN_STEPS; k++) {
      const q = (k / TURN_STEPS) * 4
      const x = q <= 2 ? 1 - q : q - 3
      const y = q <= 2 ? 1 - Math.abs(x) : Math.abs(x) - 1
      const r = Math.hypot(x, y)
      const ux = x / r
      const uy = y / r
      const lobe = read(smooth, ux * FRONT.lobeScale + s[8] + salt, uy * FRONT.lobeScale + s[9])
      const n = read(smooth, ux * FRONT.fingerScale + s[10] + drift, uy * FRONT.fingerScale + s[11] + salt)
      const finger = Math.pow(Math.max(0, 1 - Math.abs(n)), FRONT.fingerPower)
      out[k] = Math.max(FRONT.least, 1 + roll.lopsided * (ux * axisX + uy * axisY) + FRONT.lobe * roll.lobes * lobe + FRONT.finger * roll.fingers * (finger - 0.35))
    }
    return out
  }

  at(dx: number, dy: number): void {
    const px = dx * this.by
    const py = dy * this.by
    const r = Math.sqrt(px * px + py * py)
    this.empty = false
    if (r > THROWN.never) {
      this.cover = 0
      this.cool = 1
      this.halo = 0
      this.empty = true
      return
    }
    if (r < this.inside || r < 1e-3) {
      this.cover = 1
      this.cool = 0
      this.halo = 0
      return
    }
    const { m, roll, smooth } = this
    const s = roll.salts
    const drift = m.t * FRONT.drift
    const cs = FRONT.curlScale
    const wx = read(smooth, px * cs + s[12] + drift, py * cs + s[13])
    const wy = read(smooth, px * cs + s[14], py * cs + s[15] - drift)
    const bend = FRONT.curl * 0.3 * Math.min(1, r)
    const x = px + wx * bend
    const y = py + wy * bend
    let open = this.open(this.first, x, y, 1)
    if (this.second !== null) {
      open = Math.max(open, this.open(this.second, x - this.twinX, y - this.twinY, this.twin))
    }
    open += FRONT.tear * read(smooth, px * FRONT.tearScale + s[16], py * FRONT.tearScale + s[17] + drift) + m.gone * FRONT.sure
    let cover = clamp01(open / FRONT.edge + 0.5)
    let cool = FRONT.fringeCool * (1 - smoothstep(0, FRONT.fringe, open))
    if (cover < 1) {
      const qx = px + wx * THROWN.bend * 0.3 * r
      const qy = py + wy * THROWN.bend * 0.3 * r
      const inv = 1 / Math.max(1e-3, Math.sqrt(qx * qx + qy * qy))
      const flow = Math.log(r) * THROWN.along
      const n = read(smooth, qx * inv * THROWN.scale + s[18] + flow, qy * inv * THROWN.scale + s[19] - flow + drift)
      const end = THROWN.to + THROWN.ragged * read(smooth, qx * inv * FRONT.fingerScale + s[9], qy * inv * FRONT.fingerScale + s[8])
      const out = 1 - smoothstep(THROWN.from, end, r)
      const thread = Math.pow(Math.max(0, 1 - Math.abs(n) * 0.9), THROWN.power) * out * roll.thrown
      const rise = (thread - THROWN.ends * (1 - out) - THROWN.under) * THROWN.share
      this.empty = rise < -THROWN.clear && open < -this.margin
      const thick = clamp01(rise)
      if (thick > cover) {
        cover = thick
        cool = THROWN.cool - THROWN.thread * thread * out
      }
    }
    this.cover = cover
    this.cool = cool
    this.halo = cover < 1 ? HALO.strength * Math.exp(Math.min(0, open) / HALO.reach) * (1 - m.gone) : 0
  }

  /* How far inside a torn ball a point lies. */
  private open(reaches: Float32Array, x: number, y: number, size: number): number {
    const r = Math.sqrt(x * x + y * y)
    if (r < 1e-4) {
      return size
    }
    const at = turnOf(x, y) * TURN_STEPS
    const k = Math.min(TURN_STEPS - 1, Math.floor(at))
    return (reaches[k] + (reaches[k + 1] - reaches[k]) * (at - k)) * size - r
  }
}
