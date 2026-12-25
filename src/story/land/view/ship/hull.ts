import { BAYER, clamp, hash, packed, type RGB } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { DARK, EDGE, GLASS } from '../../../paint/ship.constants'
import { worn, type Wear } from '../../../paint/shipWear'
import type { SunWay } from '../../ground/ground'
import { puff } from '../puff'
import { BELLY, HIGHEST, HOME_INKS, MOSS_INKS, MOSSY, TABLE } from './lander.constants'
import { inks, nu, nv, nz, placeAt, uOf, up, vOf } from './landerTable'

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

export const slip = (f: Frame, i: number): number => Math.round(i * f.down * f.s.tip) + Math.round(Math.abs(f.s.tip) * f.half * 0.35)

/* The step of its inks a place of her has under the sun; `z` is the layer it is seen in. */
function stepOf(f: Frame, o: number, z: number, side: boolean): number {
  const { sun } = f.s
  const wv = nv[o] * f.thin + f.lean * 0.75
  const wx = nu[o] * f.c - wv * f.n
  if (side) {
    return z < 0 ? 0.02 : 0.24 + sun.y * 0.25 + (z / Math.max(1, up[o] * f.thick)) * 0.2 + wx * sun.x * 0.3
  }
  return (wx * sun.x + (nu[o] * f.n + wv * f.c) * sun.y) * 0.72 + (nz[o] * f.thin - nv[o] * f.lean * 0.5) * 0.5 + 0.02
}

/* How she is turned and lit, in steps too small to be seen, and what is worn: as long as this is the same, so is she. */
function keyOf(f: Frame, w: Wear): string {
  const { s } = f
  const fine = [s.heading * 120, s.bank * 60, s.len * 5, s.tilt * 40, s.tip * 200, s.sun.x * 60, s.sun.y * 60].map(Math.round)
  const parts = [w.gone, w.worst].flatMap((k) => [k.engine, k.fins, k.window, k.legs]).map((v) => Math.round(v * 100))
  return [...fine, ...parts, w.side, Math.round(w.mist * 50), Math.round(s.moss * 40), Math.round(s.home * 10)].join()
}

/* Her body, drawn when she turns or is lit in another way, and only laid down in between. */
export class Hull {
  private readonly cells = new Uint32Array(SIDE * SIDE)
  private key = ''

  paint(p: Screen, f: Frame, wear: Wear): void {
    const key = keyOf(f, wear)
    if (key !== this.key) {
      this.key = key
      this.draw(f, wear)
    }
    for (let j = 0; j < SIDE; j++) {
      for (let i = 0; i < SIDE; i++) {
        const v = this.cells[j * SIDE + i]
        const x = f.x + i - HALF
        const y = f.y + j - HALF
        if (v === 0 || x < 0 || y < 0 || x >= p.w || y >= p.h) {
          continue
        }
        if (v === RIM) {
          p.ink(x, y, EDGE, 0.75)
        } else {
          p.px32[y * p.w + x] = v
        }
      }
    }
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
    for (let j = -reach - top; j <= reach * f.fore + top * 0.6; j++) {
      for (let i = -reach; i <= reach; i++) {
        const row = j + slip(f, i)
        const ink = Math.abs(row) < HALF ? cellOf(f, wear, i, j) : null
        if (ink !== null) {
          cells[(row + HALF) * SIDE + i + HALF] = packed(ink[0], ink[1], ink[2])
        }
      }
    }
    for (let o = SIDE; o < cells.length - SIDE; o++) {
      if (cells[o] === 0 && (cells[o - 1] > RIM || cells[o + 1] > RIM || cells[o - SIDE] > RIM || cells[o + SIDE] > RIM)) {
        cells[o] = RIM
      }
    }
  }
}

/* Moss begins low on her and in blotches, and never takes her whole. */
function mossy(moss: number, o: number, high: number): boolean {
  if (moss <= 0) {
    return false
  }
  const u = o % TABLE.u
  const v = Math.floor(o / TABLE.u)
  return puff(u * MOSSY.u, v * MOSSY.v + 40) * MOSSY.blotch + hash(o, 9) * MOSSY.grain + Math.max(0, high) * MOSSY.low < moss * MOSSY.most
}

/* The uppermost of her that a cell of the picture shows, from her roof down to her belly. */
function cellOf(f: Frame, wear: Wear, i: number, j: number): RGB | null {
  const solid = f.thick >= 1
  const layers = Math.max(1, Math.ceil(f.thick))
  for (let z = Math.ceil(layers * HIGHEST); z >= -Math.ceil(layers * BELLY); z--) {
    const y = (j + (solid ? z : 0)) / f.fore
    const o = placeAt((i * f.c + y * f.n) / f.half, ((-i * f.n + y * f.c) / f.half + f.lean * 0.05) / f.thin)
    if (o < 0 || up[o] < 0) {
      continue
    }
    const high = up[o] * f.thick
    if (solid && (z >= 0 ? high < z - 0.5 : high * 0.5 < -z)) {
      continue
    }
    const side = solid && z < high - 1.6
    if (inks[o] === GLASS && f.s.home > 0 && wear.gone.window < 0.9) {
      return HOME_INKS[clamp(Math.floor(f.s.home * 2.6 + (nz[o] - 0.6) * 3 + 0.4 + BAYER[((j & 3) << 2) | (i & 3)] * 0.7), 0, 4)]
    }
    const ramp = mossy(f.s.moss, o, z / layers) ? MOSS_INKS : z < 0 && side ? DARK : worn(wear, uOf(o % TABLE.u), vOf(Math.floor(o / TABLE.u)), inks[o])
    return ramp[clamp(Math.floor(stepOf(f, o, z, side) * 4.2 + 0.25 + BAYER[((j & 3) << 2) | (i & 3)] * 0.55), 0, 4)]
  }
  return null
}
