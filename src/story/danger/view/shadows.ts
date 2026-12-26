import { bayer, blended, clamp, packed } from '../../base/math'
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
const ROWS = 900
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
    if (this.done.length !== p.w * p.h) {
      this.done = new Uint8Array(p.w * p.h)
    }
    this.done.fill(0)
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
    const n = Math.max(1, Math.ceil(long / STEP))
    const most = Math.ceil(Math.max(1, k.crown) * k.deep * FORE)
    const top = Math.max(0, Math.floor(Math.min(y, y + uy) - most))
    const end = Math.min(p.h - 1, ROWS - 1, Math.ceil(Math.max(y, y + uy) + most))
    from.fill(32000, top, end + 1)
    to.fill(-32000, top, end + 1)
    for (let q = 0; q <= n; q++) {
      const f = q / n
      const wide = k.wide * (1 + (k.crown - 1) * f)
      const deep = Math.max(1, k.deep * FORE * (1 + (k.crown - 1) * f))
      const cx = x + ux * f
      const cy = Math.round(y + uy * f)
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

  private fill(p: Screen, here: Here, g: Ground, { x, y, ux, uy, top, end, high }: { x: number; y: number; ux: number; uy: number; top: number; end: number; high: number }, much: number): void {
    const { w, px32 } = p
    const { done } = this
    const c = Math.round(here.x(0))
    const r = Math.round(here.flat(0))
    const ll = ux * ux + uy * uy || 1
    const foot = high * 0.18
    for (let j = top; j <= end; j++) {
      const row = j - r
      if (row < 0 || row >= g.h) {
        continue
      }
      for (let i = Math.max(0, from[j], c); i <= Math.min(w - 1, to[j], c + g.w - 1); i++) {
        const o = j * w + i
        if (done[o] === 1) {
          continue
        }
        const f = ((i - x) * ux + (j - y) * uy) / ll
        if (1.35 - f * 0.95 < bayer(i, j)) {
          continue
        }
        const cell = g.cell[row * g.w + i - c]
        /* What stands there itself, and its own wall, is not in its shadow. */
        if (g.top[cell] - g.floor[cell] > 2 || (f < 0.25 && g.floor[cell] > foot && Math.floor(cell / g.w) - row > high * 0.45)) {
          continue
        }
        done[o] = 1
        px32[o] = blended(px32[o], SHADE, Math.round(256 * DAWN.dark * much))
      }
    }
  }
}

/* The side of a house that looks to the light. */
function warm(p: Screen, here: Here, g: Ground, hut: Hut, light: Light, much: number): void {
  const { i, j, n } = maskOf(g, hut)
  const c = Math.round(here.x(0))
  const r = Math.round(here.flat(0))
  const way = clamp((light.col - hut.col) / 60, -1, 1)
  const wide = hut.hw + 4
  const { w, h, px32 } = p
  for (let k = 0; k < n; k++) {
    const x = c + i[k]
    const y = r + j[k]
    if (x < 0 || y < 0 || x >= w || y >= h) {
      continue
    }
    const f = 0.2 + 0.75 * way * ((i[k] - hut.col) / wide)
    const o = y * w + x
    const q = Math.floor(Math.abs(f) * TONES + bayer(i[k], j[k]) * 0.7) / TONES
    px32[o] = blended(px32[o], f > 0 ? LIT : SHADE, Math.round((f > 0 ? 170 : 210) * Math.min(1, q) * much))
  }
}
