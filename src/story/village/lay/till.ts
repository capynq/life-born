import type { Field } from '../../../render/closer/land/field'
import type { TableNoise } from '../../../render/closer/land/noise'
import { M } from '../../../render/closer/mats.constants'
import { hash32 } from '../../../sim/rng'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import type { Hamlet, Plot } from '../village'
import { HEARTH, PATHS, PLOTS, SOWN } from '../village.constants'
import { edgeOf } from './plot'
import { apart, cellOf, type Lie } from './lie'

/* The place a village's own land is measured from, so that it is the same from whichever ground it is seen. */
const ownOf = ({ hearth, seed }: Hamlet): Cell => ({ col: Math.round(hearth.col) - (seed % 997), row: Math.round(hearth.row) })

/* Strips of what they grow, each turned as the ground lay, its edge as ragged as a plough leaves it. */
function sow(f: Field, wet: Uint8Array, noise: TableNoise, p: Plot, o: Cell): void {
  const far = Math.ceil(Math.hypot(p.long, p.wide) * 1.2)
  const cos = Math.cos(p.turn)
  const sin = Math.sin(p.turn)
  for (let row = Math.max(0, Math.round(p.row - far * FORE)); row < Math.min(f.h, p.row + far * FORE); row++) {
    for (let col = Math.max(0, Math.round(p.col - far)); col < Math.min(f.w, p.col + far); col++) {
      const x = col - p.col
      const y = (row - p.row) / FORE
      const [u, v] = [col - o.col, row - o.row]
      const bend = (noise.at(u / 40, v / 40) - 0.5) * 9
      const a = x * cos + y * sin
      const b = -x * sin + y * cos + bend
      const rough = (noise.fbm(u / 13 + 5, v / 13) - 0.5) * PLOTS.ragged * 2
      const c = row * f.w + col
      if (wet[c] > 0 || f.owner[c] !== 0 || Math.abs(a) / p.long + rough > 1 || Math.abs(b) / p.wide + rough > 1) {
        continue
      }
      const strip = Math.floor(b / p.strip + 64)
      const h = hash32(p.seed, strip)
      const within = b / p.strip + 64 - strip
      const [ripe, between] = SOWN[h % SOWN.length]
      const row3 = Math.floor(b + 512) % 3 === 0
      f.matTop[c] = within < 0.1 ? M.meadow : row3 || noise.at(u / 3 + 9, v / 3) > 0.8 ? between : ripe
    }
  }
}

/* Where no one walks any more the green takes the ways back, patch by patch. */
const isLeft = (noise: TableNoise, col: number, row: number, left: number): boolean => left >= 1 || noise.fbm(col / 7 + 21, row / 6) < left

/* The land of one village, and the share of its ways that is still there. */
interface Tilled {
  f: Field
  wet: Uint8Array
  noise: TableNoise
  o: Cell
  left: number
}

/* A trodden way, never quite straight and thin where few walk. */
function tread({ f, wet, noise, o, left }: Tilled, from: Cell, to: Cell): void {
  const all = apart(from, to)
  const nx = -(to.row - from.row) / FORE / (all || 1)
  const ny = (to.col - from.col) / (all || 1)
  for (let d = 0; d <= all; d += PATHS.step) {
    const k = d / all
    const off = (noise.at((from.col - o.col) / 9 + d / 26, (to.row - o.row) / 9) - 0.5) * 2 * PATHS.sway * Math.sin(Math.PI * k)
    const col = from.col + (to.col - from.col) * k + nx * off
    const row = from.row + (to.row - from.row) * k + ny * off * FORE
    const half = PATHS.half * (0.7 + noise.at(d / 11, (col - o.col) / 30) * 0.7)
    for (let j = -2; j <= 2; j++) {
      for (let i = -3; i <= 3; i++) {
        const c = cellOf(f, col + i, row + j)
        if (c >= 0 && wet[c] === 0 && f.owner[c] === 0 && Math.hypot(i, j / FORE) <= half && isLeft(noise, col - o.col + i, row - o.row + j, left)) {
          f.matTop[c] = M.path
        }
      }
    }
  }
}

/* The ground about the fire is worn bare, more the nearer. */
function wear({ f, noise, o, left }: Tilled, hearth: Cell): void {
  for (let j = -HEARTH.worn; j <= HEARTH.worn; j++) {
    for (let i = -HEARTH.worn * 1.4; i <= HEARTH.worn * 1.4; i++) {
      const col = Math.round(hearth.col + i)
      const row = Math.round(hearth.row + j)
      const d = Math.hypot(i, j / FORE) / (HEARTH.worn * 1.25)
      const [u, v] = [col - o.col, row - o.row]
      const c = cellOf(f, col, row)
      if (c >= 0 && d < 1 && d + (noise.fbm(u / 9, v / 9 + 31) - 0.5) * 1.5 < 0.8 && isLeft(noise, u, v, left)) {
        f.matTop[c] = M.path
      }
    }
  }
}

/* What a village has made of its land, before anything stands on it; `left`: the share of its ways that is still there. */
export function tillLand(f: Field, lie: Lie, noise: TableNoise, h: Hamlet, left = 1): void {
  const o = ownOf(h)
  const land = { f, wet: lie.wet, noise, o, left }
  for (const p of h.plots) {
    sow(f, lie.wet, noise, p, o)
  }
  wear(land, h.hearth)
  for (const hut of h.huts) {
    tread(land, hut.door, h.hearth)
  }
  for (const p of h.plots) {
    tread(land, h.hearth, edgeOf(p, h.hearth))
  }
  if (h.water !== null) {
    tread(land, h.hearth, h.water)
  }
}
