import { clamp01, smoothstep } from '../bangFx'
import { EDDIES, GLOW, LEVEL, STREAM, VEIL, WISPS } from './plasmaDeep.constants'
import type { BangRoll } from './bangRoll'
import type { BangTiles } from './bangTiles'
import type { BangMoment } from './bangTime'
import type { BangView } from './bangView'
import { levelPair, type Level } from './levels'
import { read } from './tileRead'

interface Eddy {
  x: number
  y: number
  reach: number
  turn: number
}

const span = (range: readonly [number, number], f: number): number => range[0] + (range[1] - range[0]) * f

/* The size of the streaming gas against its last; it comes to rest late, so nothing on the screen ever stands still before the fog is gone. */
export function streamAt(t: number): number {
  return Math.exp(-STREAM.depth * Math.exp(-t / STREAM.settle) * (1 - smoothstep(STREAM.easeFrom, STREAM.restAt, t)))
}

/* The filled screen's plasma at one place of the screen, read node by node. */
export class PlasmaDeep {
  /* What it adds to the heat, the bright layer's own shape in spreads, where on the wisps the place lies and how strongly they show. */
  heat = 0
  shape = 0
  x = 0
  y = 0
  wisp = 0
  private readonly eddies: Eddy[]
  private readonly a: Level
  private readonly b: Level
  private readonly veilPer: number
  private readonly bend: number
  private readonly veilBend: number
  private readonly drift: number
  private readonly t: number
  private readonly gain: number
  private readonly box: number
  private readonly perBox: number
  private offset = 0

  constructor(view: BangView, m: BangMoment, private readonly roll: BangRoll, private readonly tiles: BangTiles) {
    const size = view.box * m.stretch * m.stream
    const wound = m.calm ? 1 : EDDIES.early + (1 - EDDIES.early) * (1 - Math.exp(-m.t / EDDIES.growS))
    const s = roll.salts
    this.box = view.box
    this.perBox = 1 / view.box
    this.eddies = Array.from({ length: EDDIES.count }, (_, k) => ({
      x: ((k + s[8 + k]) / EDDIES.count * 2 - 1) * EDDIES.spanX * size,
      y: (s[11 + k] * 2 - 1) * EDDIES.spanY * size,
      reach: span(EDDIES.reach, s[14 + k]) * size,
      turn: span(EDDIES.turn, s[17 + k]) * wound * (s[(k + 5) % 8] < 0.5 ? -1 : 1),
    }))
    const [a, b] = levelPair(size, roll.cellPx * GLOW.tilePerCell, roll, 0, smoothstep(0.75, 1, m.stretch * m.stream))
    this.a = a
    this.b = b
    this.gain = roll.contrast * (1 - (1 - GLOW.late) * smoothstep(GLOW.lateFrom, GLOW.lateTo, m.t))
    this.bend = GLOW.bend * roll.energy
    const veil = m.calm ? 1 : Math.exp(-VEIL.depth * Math.exp(-m.t / VEIL.settle) * (1 - smoothstep(STREAM.easeFrom, STREAM.restAt, m.t)))
    this.veilPer = VEIL.per / (view.box * veil)
    this.veilBend = VEIL.bend
    this.t = m.calm ? 0 : m.t
    this.drift = this.t * roll.churn
    this.offset = LEVEL.mean - this.meanOver(view)
  }

  private meanOver(view: BangView): number {
    let sum = 0
    for (let j = 0; j < LEVEL.down; j++) {
      for (let i = 0; i < LEVEL.across; i++) {
        this.at(((i + 0.5) / LEVEL.across) * view.w - view.ox, ((j + 0.5) / LEVEL.down) * view.h - view.oy)
        sum += this.heat
      }
    }
    return sum / (LEVEL.across * LEVEL.down)
  }

  at(x0: number, y0: number): void {
    let x = x0
    let y = y0
    for (const e of this.eddies) {
      const dx = x - e.x - this.box * Math.round((x - e.x) * this.perBox)
      const dy = y - e.y - this.box * Math.round((y - e.y) * this.perBox)
      const near = 1 - (dx * dx + dy * dy) / (e.reach * e.reach)
      if (near > 0) {
        const angle = e.turn * near * near
        const cos = Math.cos(angle)
        const sin = Math.sin(angle)
        x += dx * cos - dy * sin - dx
        y += dx * sin + dy * cos - dy
      }
    }
    const { a, b, bend, roll } = this
    const { smooth } = this.tiles
    const ca = this.drift * a.way
    const cb = this.drift * b.way
    const n1 = read(smooth, y * a.per + a.v + ca * GLOW.driftY, x * a.per + a.u)
    const n2 = read(smooth, y * b.per + b.v + cb * GLOW.driftY, x * b.per + b.u)
    const flow = a.weight * n1 + b.weight * n2
    const ax = x * a.per + a.u + bend * n1
    const ay = y * a.per + a.v - bend * n1
    const bx = x * b.per + b.u + bend * n2
    const by = y * b.per + b.v - bend * n2
    const great = a.weight * read(smooth, ax + ca * GLOW.driftX, ay) + b.weight * read(smooth, bx + cb * GLOW.driftX, by)
    const small = a.weight * read(smooth, ax * GLOW.smallTimes - ca * GLOW.driftX, ay * GLOW.smallTimes + ca * GLOW.driftY) + b.weight * read(smooth, bx * GLOW.smallTimes - cb * GLOW.driftX, by * GLOW.smallTimes + cb * GLOW.driftY)
    const busy = smoothstep(GLOW.quietFrom, GLOW.quietTo, flow)
    const vx = x0 * this.veilPer + roll.salts[6] + this.t * VEIL.driftX
    const vy = y0 * this.veilPer + roll.salts[7] + this.t * VEIL.driftY
    const veil = smoothstep(VEIL.from, VEIL.to, read(smooth, vx + this.veilBend * flow, vy - this.veilBend * great))
    const meet = clamp01(1 - Math.abs(great - 0.25) / WISPS.meetWidth) * smoothstep(WISPS.meetFrom, WISPS.meetTo, flow)
    this.shape = great * 0.8 + small * busy * 0.6
    this.heat = this.offset + (GLOW.great * great + GLOW.small * small * busy) * this.gain - VEIL.dark * veil + WISPS.lift * meet
    this.wisp = (WISPS.faint + WISPS.faint * busy + WISPS.meet * meet) * (1 - 0.6 * veil)
    this.x = x
    this.y = y
  }
}
