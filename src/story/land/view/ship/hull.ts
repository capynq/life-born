import { BAYER, clamp, hash, packed, type RGB } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { DARK, EDGE, GLASS } from '../../../paint/ship.constants'
import { worn, type Wear } from '../../../paint/shipWear'
import type { SunWay } from '../../ground/ground'
import { FineHull, type Ink } from '../../near/fineHull'
import { HULL } from '../../near/near.constants'
import { NearScreen } from '../../near/nearScreen'
import { puff } from '../puff'
import { BELLY, HIGHEST, HOME_INKS, MOSS_INKS, MOSSY, SEAM, TABLE } from './lander.constants'
import { coarse, LanderTable } from './landerTable'

/* How she stands in the picture. */
export interface Stand {
  /* Where on the ground, and how high her belly is over it. */
  x: number
  y: number
  z: number
  heading: number
  bank: number
  len: number
  /* 0 seen from straight above, 1 aslant as the ground is. */
  tilt: number
  legs: number
  sun: SunWay
  door: number
  /* The glow of the air on the way in. */
  heat: number
  /* How far she leans over the bent leg. */
  tip: number
  /* How far moss has grown over her. */
  moss: number
  /* Her window is lit from within, 0 to 1. */
  home: number
}

/* What every part of one picture of her needs. */
export interface Frame {
  s: Stand
  half: number
  fore: number
  thick: number
  c: number
  n: number
  x: number
  y: number
  /* How thin and how leaned her bank makes her. */
  thin: number
  lean: number
  down: 1 | -1
}

const SIDE = 128
const HALF = SIDE / 2
const RIM = 1
/* So many rows of her finer table are made a frame. */
const ROWS = 24
/* From near her skin is found to so small a part of a cell. */
const EVEN = 0.05
const BETWEEN = 5
const NOWHERE = -128
/* How far she may have turned, leaned and grown while her last drawing is still seen. */
const LATE = { heading: 0.6, bank: 0.4, len: 0.12, tilt: 0.25, tip: 0.3 } as const

export const slip = (f: Frame, i: number): number => Math.round(i * f.down * f.s.tip) + Math.round(Math.abs(f.s.tip) * f.half * 0.35)

/* Her body as she is seen from near. */
const close = new LanderTable(3)

/* The step of its inks a place of her has under the sun; `z` is the layer it is seen in. */
function stepOf(f: Frame, { nu, nv, nz, up }: LanderTable, o: number, z: number, side: boolean): number {
  const { sun } = f.s
  const wv = nv[o] * f.thin + f.lean * 0.75
  const wx = nu[o] * f.c - wv * f.n
  if (side) {
    return z < 0 ? 0.02 : 0.24 + sun.y * 0.25 + (z / Math.max(1, up[o] * f.thick)) * 0.2 + wx * sun.x * 0.3
  }
  return (wx * sun.x + (nu[o] * f.n + wv * f.c) * sun.y) * 0.72 + (nz[o] * f.thin - nv[o] * f.lean * 0.5) * 0.5 + 0.02
}

/* How she is turned and lit, in steps too small to be seen, and what is worn: as long as this is the same, so is she. */
function keysOf(f: Frame, w: Wear): { shape: string; key: string } {
  const { s } = f
  const shape = [s.heading * 120, s.bank * 60, s.len * 5, s.tilt * 40, s.tip * 200].map(Math.round).join()
  const sun = [s.sun.x * 60, s.sun.y * 60].map(Math.round)
  const parts = [w.gone, w.worst].flatMap((k) => [k.engine, k.fins, k.window, k.legs]).map((v) => Math.round(v * 100))
  return { shape, key: [shape, ...sun, ...parts, w.side, Math.round(w.mist * 50), Math.round(s.moss * 40), Math.round(s.home * 10)].join() }
}

/* Her body, drawn when she turns or is lit in another way, and only laid down in between. */
export class Hull {
  private readonly cells = new Uint32Array(SIDE * SIDE)
  private key = ''
  private readonly fine = new FineHull()
  /* The layer she is seen at in each cell, from her middle. */
  private readonly tops = new Int8Array(SIDE * SIDE)
  /* The rows and columns she and her rim lie in. */
  private readonly box = { left: 0, right: 0, top: 0, low: 0 }

  paint(p: Screen, f: Frame, wear: Wear): void {
    const { shape, key } = keysOf(f, wear)
    if (key !== this.key) {
      this.key = key
      this.draw(f, wear)
    }
    if (p instanceof NearScreen && p.fine > 1 && close.fill(ROWS) && this.close(p, f, wear, shape, key)) {
      return
    }
    const { left, right, top, low } = this.box
    for (let j = top; j <= low; j++) {
      for (let i = left; i <= right; i++) {
        const v = this.cells[j * SIDE + i]
        const x = f.x + i - HALF
        const y = f.y + j - HALF
        if (v === 0 || x < 0 || y < 0 || x >= p.w || y >= p.h) {
          continue
        }
        if (v === RIM) {
          p.ink(x, y, EDGE, 0.75)
        } else {
          p.set(x, y, v & 255, (v >>> 8) & 255, (v >>> 16) & 255)
        }
      }
    }
  }

  /* Point by point, once that is drawn. */
  private close(p: NearScreen, f: Frame, wear: Wear, shape: string, key: string): boolean {
    const reach = Math.ceil(f.half * TABLE.along) + 1
    const top = Math.ceil(f.thick * 1.4)
    const { s } = f
    return this.fine.paint(p, f.x, f.y, {
      shape, key, pose: [Math.cos(s.heading) / LATE.heading, Math.sin(s.heading) / LATE.heading, s.bank / LATE.bank, Math.log(s.len) / LATE.len, s.tilt / LATE.tilt, s.tip / LATE.tip], reach, top: -reach - top, low: Math.ceil(reach * f.fore + top * 0.6),
      inks: () => inksOf({ ...f, s: { ...s } }, wear, this.tops.slice()),
      slip: (x) => x * f.down * f.s.tip + Math.abs(f.s.tip) * f.half * 0.35,
    })
  }

  /* From a place about her middle inward to the first where she is metal all round it; the place itself while she is not drawn. */
  onto(x: number, y: number): { x: number; y: number } {
    const n = Math.ceil(Math.hypot(x, y))
    for (let k = 0; k < n; k++) {
      const i = Math.round(x * (1 - k / n))
      const j = Math.round(y * (1 - k / n))
      if (this.metal(i, j)) {
        return { x: i, y: j }
      }
    }
    return { x, y }
  }

  private metal(x: number, y: number): boolean {
    for (let j = y - 1; j <= y + 2; j++) {
      for (let i = x - 1; i <= x + 2; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) >= HALF || this.cells[(j + HALF) * SIDE + i + HALF] <= RIM) {
          return false
        }
      }
    }
    return true
  }

  private draw(f: Frame, wear: Wear): void {
    const { cells } = this
    const reach = Math.min(HALF - 1, Math.ceil(f.half * TABLE.along) + 1)
    const top = Math.ceil(f.thick * 1.4)
    cells.fill(0)
    this.tops.fill(NOWHERE)
    let [first, last] = [SIDE, 0]
    for (let j = -reach - top; j <= reach * f.fore + top * 0.6; j++) {
      for (let i = -reach; i <= reach; i++) {
        const row = j + slip(f, i)
        const spot = { x: i, y: j, i, j, step: 1, from: topOf(f), z: 0 }
        const ink = Math.abs(row) < HALF ? cellOf(f, coarse, wear, spot) : null
        if (ink !== null) {
          if (Math.abs(j) < HALF) {
            this.tops[(j + HALF) * SIDE + i + HALF] = spot.z
          }
          cells[(row + HALF) * SIDE + i + HALF] = packed(ink[0], ink[1], ink[2])
          first = Math.min(first, row + HALF)
          last = Math.max(last, row + HALF)
        }
      }
    }
    this.rim(reach + 1, first, last)
  }

  private rim(half: number, first: number, last: number): void {
    const { cells, box } = this
    Object.assign(box, { left: Math.max(0, HALF - half), right: Math.min(SIDE - 1, HALF + half), top: Math.max(1, first - 1), low: Math.min(SIDE - 2, last + 1) })
    for (let j = box.top; j <= box.low; j++) {
      for (let o = j * SIDE + box.left; o <= j * SIDE + box.right; o++) {
        if (cells[o] === 0 && (cells[o - 1] > RIM || cells[o + 1] > RIM || cells[o - SIDE] > RIM || cells[o + SIDE] > RIM)) {
          cells[o] = RIM
        }
      }
    }
  }
}

/* Moss begins low on her and in blotches, and never takes her whole. */
function mossy(moss: number, { wide, scale }: LanderTable, o: number, high: number): boolean {
  if (moss <= 0) {
    return false
  }
  const u = (o % wide) / scale
  const v = Math.floor(o / wide) / scale
  return puff(u * MOSSY.u, v * MOSSY.v + 40) * MOSSY.blotch + hash(o, 9) * MOSSY.grain + Math.max(0, high) * MOSSY.low < moss * MOSSY.most
}

/* A place of the picture about her middle, in cells; the point it is dithered by, and how high a layer of her is; from which layer down she is looked for, and where she was found. */
interface Spot {
  x: number
  y: number
  i: number
  j: number
  step: number
  from: number
  z: number
}

/* The place of her table that is seen at layer `z`, or -1 where she is not so high there or not so low. */
function there(f: Frame, table: LanderTable, x: number, y: number, z: number, step: number): number {
  const solid = f.thick >= 1
  const deep = (y + (solid ? z : 0)) / f.fore
  const o = table.placeAt((x * f.c + deep * f.n) / f.half, ((-x * f.n + deep * f.c) / f.half + f.lean * 0.05) / f.thin)
  if (o < 0 || table.up[o] < 0) {
    return -1
  }
  const high = table.up[o] * f.thick
  return (solid && (z >= 0 ? high < z - step / 2 : high * 0.5 < -z)) ? -1 : o
}

const topOf = (f: Frame): number => Math.ceil(Math.max(1, Math.ceil(f.thick)) * HIGHEST)

/* Her inks from near. What was found cell by cell tells where there is nothing of her, and above which layer: `tops` as she was drawn then. */
function inksOf(f: Frame, wear: Wear, tops: Int8Array): Ink {
  const highest = topOf(f)
  const from = Int8Array.from(tops, (_, o) => {
    let most = NOWHERE
    for (let k = 0; k < 9; k++) {
      most = Math.max(most, tops[o + (k % 3) - 1 + (Math.floor(k / 3) - 1) * SIDE] ?? NOWHERE)
    }
    return most === NOWHERE ? NOWHERE : Math.min(highest, most + 1)
  })
  return (x, y, i, j, fine) => {
    const o = (Math.round(y) + HALF) * SIDE + Math.round(x) + HALF
    const top = from[o] ?? NOWHERE
    return top === NOWHERE ? null : cellOf(f, close, wear, { x, y, i, j, step: fine >= HULL.split ? 0.5 : 1, from: top, z: 0 })
  }
}

/* The uppermost of her that a place of the picture shows, from her roof down to her belly. */
function cellOf(f: Frame, table: LanderTable, wear: Wear, spot: Spot): RGB | null {
  const { x, y, i, j, step, from } = spot
  const { up, nz, inks, wide } = table
  const solid = f.thick >= 1
  const layers = Math.max(1, Math.ceil(f.thick))
  const grain = BAYER[((j & 3) << 2) | (i & 3)]
  const low = -Math.ceil(layers * BELLY)
  for (let z = from; z >= low; z -= step) {
    let o = there(f, table, x, y, z, step)
    /* Her round belly has no steps from near: between two layers its rim is looked for. */
    for (let part = 1; o < 0 && table === close && z < 1 && z > low && part < BETWEEN; part++) {
      o = there(f, table, x, y, z - (part * step) / BETWEEN, 0)
    }
    if (o < 0) {
      continue
    }
    spot.z = z
    if (table === close) {
      for (let part = step / 2, up = z; part > EVEN; part /= 2) {
        const higher = there(f, table, x, y, up + part, 0)
        up += higher < 0 ? 0 : part
        o = higher < 0 ? o : higher
      }
    }
    const high = up[o] * f.thick
    const side = solid && z < high - 1.6
    if (inks[o] === GLASS && f.s.home > 0 && wear.gone.window < 0.9) {
      return HOME_INKS[clamp(Math.floor(f.s.home * 2.6 + (nz[o] - 0.6) * 3 + 0.4 + grain * 0.7), 0, 4)]
    }
    const [u, v] = [table.uOf(o % wide), table.vOf(Math.floor(o / wide))]
    const ramp = mossy(f.s.moss, table, o, z / layers) ? MOSS_INKS : z < 0 && side ? DARK : worn(wear, u, v, inks[o])
    return ramp[clamp(Math.floor((stepOf(f, table, o, z, side) - (table === close && isSeam(u, v) ? SEAM.dark : 0)) * 4.2 + 0.25 + grain * 0.55), 0, 4)]
  }
  return null
}

/* The line between two of her plates, seen only from near. */
function isSeam(u: number, v: number): boolean {
  const b = v * SEAM.across
  const a = u * SEAM.along + (Math.floor(b) & 1) * 0.5
  return a - Math.floor(a) < SEAM.wide * SEAM.along || b - Math.floor(b) < SEAM.wide * SEAM.across
}
