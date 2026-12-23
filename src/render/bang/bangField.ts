import { clamp01, smoothstep } from '../bangFx'
import { CALM, CELLS, CHURN, FOG, FRONT, MATTER, PRESS, THREADS, WIDE_BEND } from './bang.constants'
import { EMBERS, RIFT, SWIRL } from './bangRoll.constants'
import type { BangRoll } from './bangRoll'
import type { MatterMap } from './bangMatter'
import type { BangTiles } from './bangTiles'
import { THREAD_TILE } from './bangTiles.constants'
import type { BangMoment } from './bangTime'
import { FrontEdge } from './frontEdge'
import { levelPair } from './levels'
import { PlasmaDeep } from './plasmaDeep'
import { read } from './tileRead'
import { NODE_PX, type BangView } from './bangView'
import { DEEP } from './plasmaDeep.constants'

/* The plasma on a coarse grid, one node every four art pixels: how hot, how thick, which of the two leans, and where on the thread tile each node looks. The art pixels between are filled in by bangPaint. */

const TAU = Math.PI * 2

/* The swirl's turn by the distance from the origin in boxes of the pattern. */
const SPIN_STEPS = 2048
const SPIN_PER = SPIN_STEPS / 4

function readMatter(map: MatterMap, u: number, v: number): number {
  const n = MATTER.cells
  const x = (u - Math.floor(u)) * n
  const y = (v - Math.floor(v)) * n
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const x0 = ix % n
  const x1 = (ix + 1) % n
  const y0 = (iy % n) * n
  const y1 = ((iy + 1) % n) * n
  const top = map[y0 + x0] + (map[y0 + x1] - map[y0 + x0]) * fx
  const low = map[y1 + x0] + (map[y1 + x1] - map[y1 + x0]) * fx
  return top + (low - top) * fy
}

const BLENDED = ['heat', 'cover', 'lean', 'thread', 'dense'] as const
const PLACES = ['x', 'y'] as const

function mixInto(out: Float32Array, a: Float32Array, b: Float32Array, f: number): void {
  for (let o = 0; o < out.length; o++) {
    out[o] = a[o] + (b[o] - a[o]) * f
  }
}

export type FillRows = (from: number, to: number) => void

export class BangField {
  nx = 0
  ny = 0
  heat = new Float32Array(0)
  cover = new Float32Array(0)
  lean = new Float32Array(0)
  /* How strongly the threads show, against the moment's own strength. */
  thread = new Float32Array(0)
  /* The matter's contrast under each node. */
  dense = new Float32Array(0)
  /* Light of the burst past its edge; only while `lit`. */
  halo = new Float32Array(0)
  lit = false
  /* The gas's own place under each node, and the same on the thread tile once `place` has run. */
  x = new Float32Array(0)
  y = new Float32Array(0)
  u = new Float32Array(0)
  v = new Float32Array(0)
  /* The thread tile's second size: twice the first, set off by this much, and the share of it. */
  shiftU = 0
  shiftV = 0
  second = 0

  /* Whether its places are on the wisps' tile or the burst's threads. */
  wispy = false
  private readonly spinCos = new Float32Array(SPIN_STEPS + 1)
  private readonly spinSin = new Float32Array(SPIN_STEPS + 1)

  private wind(turn: number): void {
    for (let k = 0; k <= SPIN_STEPS; k++) {
      const angle = turn * Math.exp((-k / SPIN_PER) * SWIRL.fall)
      this.spinCos[k] = Math.cos(angle)
      this.spinSin[k] = Math.sin(angle)
    }
  }

  ensure(w: number, h: number): void {
    const nx = Math.ceil(w / NODE_PX) + 1
    const ny = Math.ceil(h / NODE_PX) + 1
    if (nx === this.nx && ny === this.ny && this.heat.length === nx * ny) {
      return
    }
    this.nx = nx
    this.ny = ny
    this.make(nx * ny)
  }

  private make(n: number): void {
    this.heat = new Float32Array(n)
    this.cover = new Float32Array(n)
    this.lean = new Float32Array(n)
    this.thread = new Float32Array(n)
    this.dense = new Float32Array(n)
    this.halo = new Float32Array(n)
    this.x = new Float32Array(n)
    this.y = new Float32Array(n)
    this.u = new Float32Array(n)
    this.v = new Float32Array(n)
  }

  /* A moment between two others. Where one is on the wisps and the other still on the burst's threads, both are faded out and the places come from the one that `wispy` asks for. */
  blend(a: BangField, b: BangField, f: number, wispy: boolean): void {
    this.nx = a.nx
    this.ny = a.ny
    const n = a.heat.length
    if (this.heat.length !== n) {
      this.make(n)
    }
    for (const name of BLENDED) {
      mixInto(this[name], a[name], b[name], f)
    }
    const own = a.wispy === b.wispy ? null : a.wispy === wispy ? a : b
    for (const name of PLACES) {
      mixInto(this[name], (own ?? a)[name], (own ?? b)[name], f)
    }
    this.lit = false
    this.wispy = wispy
  }

  /* Lays the places on the thread tile at the moment's own size, so fields of different sizes can be blended before. */
  place(view: BangView, m: BangMoment, roll: BangRoll): void {
    const own = m.stretch * (this.wispy ? m.stream : 1)
    const fine = levelPair(view.box * own, THREADS.sizePx * THREADS.perTile, roll, CELLS.levels, smoothstep(0.75, 1, own))
    const step = fine[0].per * THREAD_TILE
    const fromU = fine[0].u * THREAD_TILE
    const fromV = fine[0].v * THREAD_TILE
    this.shiftU = Math.floor(fine[1].u * THREAD_TILE - 2 * fromU) & (THREAD_TILE - 1)
    this.shiftV = Math.floor(fine[1].v * THREAD_TILE - 2 * fromV) & (THREAD_TILE - 1)
    this.second = fine[1].weight / (fine[0].weight + fine[1].weight)
    const { x, y, u, v } = this
    for (let o = 0; o < x.length; o++) {
      u[o] = x[o] * step + fromU
      v[o] = y[o] * step + fromV
    }
  }

  /* After the event only the matter is read, for the ripples. */
  fillMatter(view: BangView, map: MatterMap): void {
    this.ensure(view.w, view.h)
    this.cover.fill(0)
    this.lit = false
    for (let j = 0, o = 0; j < this.ny; j++) {
      for (let i = 0; i < this.nx; i++, o++) {
        this.dense[o] = readMatter(map, (i * NODE_PX - view.ox) / view.box, (j * NODE_PX - view.oy) / view.box)
      }
    }
  }

  fill(view: BangView, m: BangMoment, roll: BangRoll, tiles: BangTiles, map: MatterMap): void {
    this.plan(view, m, roll, tiles, map)(0, Number.POSITIVE_INFINITY)
    this.place(view, m, roll)
  }

  /* All that is the same for the whole moment is worked out here; what comes back fills the rows it is told to. */
  plan(view: BangView, m: BangMoment, roll: BangRoll, tiles: BangTiles, map: MatterMap): FillRows {
    this.ensure(view.w, view.h)
    const { spinCos, spinSin } = this
    const { nx, ny, heat, cover, lean, thread, x: placeX, y: placeY } = this
    const { dense: known, halo } = this
    const { smooth, boil } = tiles
    const size = view.box * m.stretch
    const rest = smoothstep(0.75, 1, m.stretch)
    const [a, b] = levelPair(size, roll.cellPx * CELLS.perTile, roll, 0, rest)
    const bendBy = (CHURN.bend * roll.energy) / CELLS.bendOver
    const bendA = (bendBy * a.weight) / a.per
    const bendB = (bendBy * b.weight) / b.per
    const slow = WIDE_BEND.amount * size * smoothstep(WIDE_BEND.fromStretch, 1, m.stretch)
    const slowU = roll.salts[22]
    const slowV = roll.salts[23]
    const deep = m.deep > 0 ? new PlasmaDeep(view, m, roll, tiles) : null
    const boils = m.deep < 1
    const wispy = m.deep >= DEEP.swap
    this.wispy = wispy
    const edge = m.gone < 1 ? new FrontEdge(view, m, roll, smooth) : null
    const front = edge === null || edge.clears(view) ? null : edge
    this.lit = front !== null
    const c = m.churn
    const ca = c * a.way
    const cb = c * b.way
    const toBox = 1 / size
    const turn = m.calm ? 0 : roll.swirl * TAU * Math.pow(1 - m.stretch, SWIRL.power) * 0.5
    const rift = roll.rare.has('rift') ? RIFT.depth * smoothstep(RIFT.from, RIFT.from + 1.5, m.t) * (1 - smoothstep(RIFT.to - 3, RIFT.to, m.t)) : 0
    const riftX = Math.cos(roll.axis + 1.1)
    const riftY = Math.sin(roll.axis + 1.1)
    const embers = roll.rare.has('embers') ? EMBERS.gain * m.thin : 0
    const spin = turn !== 0
    if (spin) {
      this.wind(turn)
    }
    const wide = Math.hypot(view.w, view.h) / 2
    const alongX = Math.cos(roll.axis)
    const alongY = Math.sin(roll.axis)
    return (from, to) => {
      for (let j = from, o = from * nx; j < Math.min(ny, to); j++) {
        const y0 = j * NODE_PX - view.oy
        for (let i = 0; i < nx; i++, o++) {
          const x0 = i * NODE_PX - view.ox
          let x = x0
          let y = y0
          if (front !== null) {
            front.at(x0, y0)
            halo[o] = front.halo
            if (front.empty) {
              cover[o] = 0
              continue
            }
          }
          if (spin) {
            const k = Math.min(SPIN_STEPS, Math.sqrt(x0 * x0 + y0 * y0) * toBox * SPIN_PER)
            const cos = spinCos[k | 0]
            const sin = spinSin[k | 0]
            x = x0 * cos - y0 * sin
            y = x0 * sin + y0 * cos
          }
          let wx = 0
          let cells = 0
          let add = 0
          let tx = x
          let ty = y
          let strong = 1
          if (boils) {
            if (slow > 0) {
              const su = x * toBox + slowU
              const sv = y * toBox + slowV
              x += slow * read(smooth, su, sv)
              y += slow * read(smooth, sv, su)
            }
            const ax = x * a.per * 2 + a.u
            const ay = y * a.per * 2 + a.v
            const bu = x * b.per * 2 + b.u
            const bv = y * b.per * 2 + b.v
            const w1 = read(smooth, ax + c, ay)
            const w2 = read(smooth, bu + c, bv)
            let bx = bendA * w1 + bendB * w2
            let by = bendA * read(smooth, ay, ax - c) + bendB * read(smooth, bv, bu - c)
            const along = roll.flow * (bx * alongX + by * alongY)
            bx += along * alongX * 2 - roll.flow * bx * 0.6
            by += along * alongY * 2 - roll.flow * by * 0.6
            wx = a.weight * w1 + b.weight * w2
            const gx = x + bx
            const gy = y + by
            cells = a.weight * read(boil, gx * a.per + a.u - ca * CHURN.driftX, gy * a.per + a.v + ca * CHURN.driftY) + b.weight * read(boil, gx * b.per + b.u - cb * CHURN.driftX, gy * b.per + b.v + cb * CHURN.driftY)
            add = m.cells * cells
            tx = x + (gx - x) * CHURN.threadShare
            ty = y + (gy - y) * CHURN.threadShare
          }
          if (deep !== null) {
            deep.at(x0, y0)
            const f = m.deep
            add += (deep.heat - add) * f
            cells += (deep.shape - cells) * f
            wx += (deep.shape - wx) * f
            if (wispy) {
              tx = deep.x
              ty = deep.y
              strong = deep.wisp
            }
          }
          const dense = readMatter(map, x0 / view.box, y0 / view.box)
          known[o] = dense
          let h = m.heat + add + m.matter * dense
          if (rift > 0) {
            const far = (x * riftX + y * riftY) * toBox + (roll.salts[21] - 0.5) * 0.3 + RIFT.bend * 0.35 * wx
            h -= rift * Math.exp(-((far / RIFT.width) ** 2))
          }
          if (embers > 0 && dense > EMBERS.from) {
            h += embers * (dense - EMBERS.from)
          }
          if (h > PRESS.from) {
            h = PRESS.from + (h - PRESS.from) * PRESS.by
          }
          let k = 1
          if (m.left < 1) {
            const far = Math.hypot(x0, y0) / wide
            const up = clamp01(m.left * 2 - CALM.spread * far + CALM.uneven * cells)
            h -= FRONT.fringeCool * (1 - up)
            k = Math.min(1, up * 3)
          }
          if (m.thin > 0) {
            const thick = clamp01((m.fogCells * cells + FOG.matter * dense - m.level) / FOG.soft)
            k *= Math.min(1, thick * 2)
            h -= FOG.dark * m.thin * (1 - thick)
          }
          if (front !== null) {
            k *= front.cover
            h -= front.cool
          }
          heat[o] = h
          cover[o] = k
          lean[o] = roll.second + 0.3 * wx - 0.2
          thread[o] = strong
          placeX[o] = tx
          placeY[o] = ty
        }
      }
    }
  }
}
