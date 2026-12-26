import { BAYER, blended, clamp, packed } from '../../base/math'
import type { Screen } from '../../base/screen'
import { maskOf } from '../../fire/hutMask'
import type { Ground } from '../../land/ground/ground'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell, Here } from '../../land/here'
import { apart, lengthOf } from '../../village/lay/lie'
import { topOf } from '../../village/folk/fires'
import type { Hut } from '../../village/village'
import { COMES, DAWN } from '../danger.constants'
import { wayOf, type Rock } from '../rock'

/* What throws a shadow: its foot, half its width and depth there, how much wider it is above, and how high. */
export interface Caster extends Cell {
  wide: number
  deep: number
  crown: number
  high: number
}

interface Light extends Cell {
  z: number
  /* How long a shadow is at the least for each cell of height. */
  low: number
}

const SHADE = packed(30, 20, 48)
const LIT = packed(255, 188, 104)
const STEP = 3
/* The light on a wall goes over into shade in so many steps. */
const TONES = 5
const ROWS = 2048
const from = new Int16Array(ROWS)
const to = new Int16Array(ROWS)

const ofHut = (k: Hut): Caster => ({ col: k.col, row: k.row, wide: k.hd === 0 ? k.hw : k.hw * Math.abs(k.ux) + k.hd * Math.abs(k.uy), deep: k.hd === 0 ? k.hw : k.hw * Math.abs(k.uy) + k.hd * Math.abs(k.ux), crown: 0.72, high: topOf(k) - k.floor })

/* The shadows of houses, trees and people in the light of a rock: long at first, turning as it comes, and running outward as it strikes. */
export class Shadows {
  private huts: Hut[] = []
  private made = 0
  private still: Caster[] = []
  private done = new Uint8Array(0)

  /* Those about the place it comes to. */
  begin({ hamlets, trees }: Ground, at: Cell): void {
    this.made = 0
    this.huts = hamlets.flatMap((k) => k.huts).filter((k) => apart(k, at) < DAWN.round)
    const near = trees.filter((k) => apart(k, at) < DAWN.round).sort((a, b) => apart(a, at) - apart(b, at)).slice(0, DAWN.trees)
    this.still = [...this.huts.map(ofHut), ...near.map((k) => ({ col: k.col, row: k.row, wide: 1.6, deep: 1.6, crown: 3.4, high: k.high }))]
  }

  /* On the ground, before anything that stands there. */
  paint(p: Screen, here: Here, rock: Rock, much: number, alive: readonly Cell[]): void {
    const g = here.ground
    if (g === null || much < 0.03) {
      return
    }
    const all = p.w * p.h * p.fine ** 2
    if (this.done.length < all) {
      this.done = new Uint8Array(Math.ceil(all * 1.25))
    }
    this.done.fill(0, 0, all)
    const way = rock.flung ? 1 : wayOf(rock.near)
    const light = { col: rock.col, row: rock.row - COMES.behind * (1 - way), z: Math.max(8, rock.z), low: DAWN.long * Math.max(0, 1 - rock.age / 4.5) }
    for (const k of this.still) {
      this.cast(p, here, g, k, light, much)
    }
    for (const k of alive) {
      this.cast(p, here, g, { col: k.col, row: k.row, wide: 2.5, deep: 1.6, crown: 1, high: 12 }, light, much)
    }
    /* The first time, one house more with every frame: each needs its outline made. */
    this.made = Math.min(this.huts.length, this.made + 1)
    for (const k of this.huts.slice(0, this.made)) {
      warm(p, here, g, k, light, much)
    }
  }

  /* Its foot drawn out along the ground away from the light: row by row from where to where. */
  private cast(p: Screen, here: Here, g: Ground, k: Caster, light: Light, much: number): void {
    const x = here.x(k.col)
    const y = here.y(k.row, k.col)
    if (x < -150 || y < -120 || x > p.w + 150 || y > p.h + 120) {
      return
    }
    const dx = k.col - light.col
    const dy = (k.row - light.row) / FORE
    const d = lengthOf(k.col - light.col, k.row - light.row) || 1
    const long = k.high * clamp(d / light.z, light.low, DAWN.long)
    const ux = (dx / d) * long
    const uy = (dy / d) * long * FORE
    const { fine } = p
    const thick = k.deep * FORE
    /* From near no gap may be seen between two of its ovals. */
    const n = Math.max(1, Math.ceil(long / (fine > 1 ? clamp(thick, 1, STEP) : STEP)))
    const most = Math.ceil(Math.max(1, k.crown) * thick)
    const top = Math.max(0, Math.floor(Math.min(y, y + uy) - most) * fine)
    const end = Math.min(p.h * fine - 1, ROWS - 1, Math.ceil(Math.max(y, y + uy) + most) * fine)
    from.fill(32000, top, end + 1)
    to.fill(-32000, top, end + 1)
    for (let q = 0; q <= n; q++) {
      const f = q / n
      const wide = k.wide * (1 + (k.crown - 1) * f) * fine
      const deep = Math.max(1, thick * (1 + (k.crown - 1) * f)) * fine
      const cx = (x + ux * f) * fine
      const cy = Math.round((y + uy * f) * fine)
      for (let j = Math.ceil(-deep); j <= deep; j++) {
        const row = cy + j
        if (row >= top && row <= end) {
          const half = wide * Math.sqrt(Math.max(0, 1 - (j / deep) ** 2))
          from[row] = Math.min(from[row], cx - half)
          to[row] = Math.max(to[row], cx + half)
        }
      }
    }
    this.fill(p, here, g, { x, y, ux, uy, top, end, high: k.high + here.height(k.col, k.row) }, much)
  }

  /* `top` to `end` are rows of points, the rest is in cells. */
  private fill(p: Screen, here: Here, g: Ground, { x, y, ux, uy, top, end, high }: { x: number; y: number; ux: number; uy: number; top: number; end: number; high: number }, much: number): void {
    const { fine, px32 } = p
    const { done } = this
    const wide = p.w * fine
    const c = Math.round(here.x(0))
    const r = Math.round(here.flat(0))
    const ll = ux * ux + uy * uy || 1
    const foot = high * 0.18
    const share = Math.round(256 * DAWN.dark * much)
    for (let j = top; j <= end; j++) {
      const row = Math.floor(j / fine) - r
      if (row < 0 || row >= g.h) {
        continue
      }
      const down = ((j + 0.5) / fine - 0.5 - y) * uy
      const dither = (j & 3) << 2
      const last = Math.min(wide - 1, to[j], (c + g.w) * fine - 1)
      let was = -1
      let free = false
      for (let i = Math.max(0, from[j], c * fine); i <= last; i++) {
        const o = j * wide + i
        if (done[o] === 1) {
          continue
        }
        const f = (((i + 0.5) / fine - 0.5 - x) * ux + down) / ll
        if (1.35 - f * 0.95 < BAYER[dither | (i & 3)]) {
          continue
        }
        const col = ((i / fine) | 0) - c
        if (col !== was) {
          was = col
          free = lies(g, row, g.cell[row * g.w + col], f < 0.25, { foot, high })
        }
        if (free) {
          done[o] = 1
          px32[o] = blended(px32[o], SHADE, share)
        }
      }
    }
  }
}

/* What stands there itself, and its own wall, is not in its shadow. */
const lies = (g: Ground, row: number, cell: number, close: boolean, { foot, high }: { foot: number; high: number }): boolean =>
  g.top[cell] - g.floor[cell] <= 2 && !(close && g.floor[cell] > foot && Math.floor(cell / g.w) - row > high * 0.45)

/* The side of a house that looks to the light. */
function warm(p: Screen, here: Here, g: Ground, hut: Hut, light: Light, much: number): void {
  const { i, j, n } = maskOf(g, hut)
  const c = Math.round(here.x(0))
  const r = Math.round(here.flat(0))
  const way = clamp((light.col - hut.col) / 60, -1, 1)
  const wide = hut.hw + 4
  const { fine, w, h, px32 } = p
  for (let k = 0; k < n; k++) {
    const x = c + i[k]
    const y = r + j[k]
    if (x < 0 || y < 0 || x >= w || y >= h) {
      continue
    }
    for (let q = 0; q < fine * fine; q++) {
      const u = q % fine
      const v = Math.floor(q / fine)
      const f = 0.2 + 0.75 * way * ((i[k] + (u + 0.5) / fine - 0.5 - hut.col) / wide)
      const o = (y * fine + v) * w * fine + x * fine + u
      const tone = Math.floor(Math.abs(f) * TONES + BAYER[(((j[k] * fine + v) & 3) << 2) | ((i[k] * fine + u) & 3)] * 0.7) / TONES
      px32[o] = blended(px32[o], f > 0 ? LIT : SHADE, Math.round((f > 0 ? 170 : 210) * Math.min(1, tone) * much))
    }
  }
}
