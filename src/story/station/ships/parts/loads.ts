import { clamp, hash, type RGB } from '../../../base/math'
import { barIn, drumIn } from '../../look/yard/clip'
import type { Plate } from '../../look/plate'
import { COPPER, FROST, GOLD, LEAF, WOOD } from '../kit/dress.constants'
import type { Bounds } from '../kit/body'
import type { Draft } from '../kit/draft'
import type { Nature } from '../people'
import { glass } from './rigging'
import { crate, globe, tank, tower } from './vessels'

type Ramp = readonly RGB[]
/* What a freighter bears: boxes, balls, lying drums, silos that stand, a heap of what was dug or reaped, hewn blocks, trunks, great reels, or water and gardens in glass. */
export type Ware = 'boxes' | 'balls' | 'drums' | 'silos' | 'bulk' | 'blocks' | 'logs' | 'reels' | 'clear'

/* What a people sends out, by what its first world is like. */
const WARES: Record<Nature, readonly Ware[]> = {
  ice: ['blocks', 'drums', 'boxes', 'balls', 'reels'],
  sea: ['clear', 'balls', 'boxes', 'silos', 'reels'],
  desert: ['bulk', 'silos', 'boxes', 'drums', 'blocks'],
  land: ['logs', 'boxes', 'bulk', 'clear', 'balls'],
}
/* What is dug or reaped there, and hewn. */
const HEAPS: Record<Nature, Ramp> = { ice: FROST, sea: LEAF, desert: COPPER, land: GOLD }
/* Which ware is in which hold, bow to stern: all the first, by turns, or one other among them. */
const ORDERS: readonly (readonly (0 | 1)[])[] = [[0], [0, 1], [0, 0, 1], [1, 0, 0, 0]]
/* What lies on her far side is only seen as a shape. */
const FAR: Record<Ware, Ware> = { boxes: 'boxes', balls: 'balls', drums: 'drums', silos: 'silos', bulk: 'boxes', blocks: 'boxes', logs: 'drums', reels: 'balls', clear: 'drums' }

/* What one ship has on board. */
export interface Cargo { wares: readonly [Ware, Ware]; order: readonly (0 | 1)[]; inks: readonly Ramp[]; stripe: RGB | null }

/* Its load: the next ship of theirs bears something else. */
export function cargoOf(d: Draft): Cargo {
  const { dress: { nature, skin, second, dyes }, dice, folk } = d
  const all = WARES[nature]
  const first = dice.turn(all.length, folk.whole(70, 0, all.length - 1))
  const dyed = [dyes.deep, dyes.mid, dyes.mid, dyes.fill]
  const pool: readonly Ramp[] = [second, dyed, skin, GOLD, COPPER]
  const from = dice.turn(pool.length, folk.whole(71, 0, 4))
  const many = dice.whole(700, 1, 4)
  return {
    wares: [all[first], all[(first + dice.whole(701, 1, all.length - 1)) % all.length]], order: ORDERS[dice.whole(702, 0, ORDERS.length - 1)],
    inks: Array.from({ length: many }, (_, k) => pool[(from + k * 2) % pool.length]), stripe: dice.yes(703, 0.6) ? dyes.pale : null,
  }
}

/* A place to stow something in: from when on it is there, how deep it lies, what it hangs from, and whether it is on the far side. */
export interface Hold extends Bounds { at: number; z: number; from?: number; far?: boolean }

/* One piece of a load, with its true bounds. */
interface Piece extends Bounds { lay(p: Plate): void }
interface Lot extends Bounds { ink(n: number): Ramp; stripe(n: number): RGB | null; bone: Ramp; wall: Ramp; heap: Ramp; water: boolean; hangs: boolean; at(n: number): number }

const about = (long: number, by: number): number => Math.max(1, Math.round(long / by))
/* `n` places side by side, with a gap between each two. */
export const berths = (a: number, b: number, n: number, gap: number): [number, number][] => Array.from({ length: n }, (_, k) => [Math.round(a + (k * (b - a + gap)) / n), Math.round(a + ((k + 1) * (b - a + gap)) / n - gap)])

function boxes({ x0, x1, y0, y1, ink, stripe, hangs, at }: Lot): Piece[] {
  const [cols, rows] = [berths(x0, x1, about(x1 - x0, 50), 5), berths(y0, y1, about(y1 - y0, 47), 2)]
  return cols.flatMap(([a, b], k) => rows.flatMap(([t, f], q) => {
    const last = rows.length > 1 && q === (hangs ? rows.length - 1 : 0)
    return last && at(k * 9 + 3) < 0.3 ? [] : [{ x0: a, x1: b, y0: t, y1: f, lay: (p: Plate) => crate(p, a, t, b, f, ink(k * 5 + q), stripe(k * 5 + q)) }]
  }))
}

function balls({ x0, x1, y0, y1, ink, stripe, bone }: Lot): Piece[] {
  const ny = about(y1 - y0, 116)
  const high = (y1 - y0) / ny
  const nx = Math.max(1, Math.round((x1 - x0) / high))
  const r = Math.floor(Math.min(high, (x1 - x0) / nx) / 2 - 1)
  return berths(x0, x1, nx, 0).flatMap(([a, b], k) => berths(y0, y1, ny, 0).map(([t, f], q) => {
    const [x, y] = [Math.round((a + b) / 2), Math.round((t + f) / 2)]
    return { x0: x - r, x1: x + r, y0: y - r, y1: y + r, lay: (p: Plate) => {
      globe(p, x, y, r, ink(k + q * 7), stripe(k), k % 2 === 1)
      barIn(p, x - r * 0.62, y - r * 0.8, x + r * 0.62, y - r * 0.8, 6, bone[3])
    } }
  }))
}

function drums({ x0, x1, y0, y1, ink, stripe, bone }: Lot): Piece[] {
  return berths(x0, x1, about(x1 - x0, 176), 8).flatMap(([a, b], k) => berths(y0, y1, about(y1 - y0, 66), 2).map(([t, f], q) => (
    { x0: a, x1: b, y0: t, y1: f, lay: (p: Plate) => tank(p, { x0: a, x1: b, y: (t + f) / 2, r: (f - t) / 2 }, ink(k + q * 3), stripe(q), bone) })))
}

function silos({ x0, x1, y0, y1, ink, stripe, hangs, at }: Lot): Piece[] {
  return berths(x0, x1, about(x1 - x0, 60), 5).map(([a, b], k) => {
    const [r, x, less] = [(b - a) / 2, Math.round((a + b) / 2), Math.round(at(k * 9 + 5) * (y1 - y0) * 0.24)]
    const [t, f] = hangs ? [y0, y1 - less] : [y0 + less, y1]
    const cap = Math.min(r, (f - t) * 0.4)
    return { x0: a, x1: b, y0: t, y1: f, lay: (p: Plate) => {
      globe(p, x, hangs ? f - r : t + r, r - 1, ink(k), null)
      tower(p, hangs ? { x, y0: t, y1: f - cap, r } : { x, y0: t + cap, y1: f, r }, ink(k), stripe(k))
    } }
  })
}

/* An open trough, and what is heaped in it. */
function bulk({ x0, x1, y0, y1, wall, bone, heap, at }: Lot): Piece[] {
  return berths(x0, x1, about(x1 - x0, 150), 8).map(([a, b], k) => {
    const [mid, half, high, lean] = [(a + b) / 2, (b - a) / 2, y1 - y0, (at(k * 9 + 7) - 0.5) * 0.7]
    const rim = Math.round(y0 + high * 0.44)
    return { x0: a, x1: b, y0, y1, lay: (p: Plate) => {
      const { left, top, w, h } = p.box
      for (let x = Math.max(a, left); x < Math.min(b, left + w); x++) {
        const u = (x - mid) / half
        const crest = y0 + high * 0.46 * Math.abs(u - lean * (1 - u * u)) ** 1.5 + hash(Math.floor(x / 5), k) * 6
        const foot = y1 - Math.max(0, (Math.abs(u) - 0.62) / 0.38) * high * 0.3
        for (let y = Math.max(Math.ceil(Math.min(crest, rim)), top); y < Math.min(foot, top + h); y++) {
          if (y < rim) {
            const n = hash(Math.floor((x + (Math.floor(y / 4) % 2) * 3) / 6) + Math.floor(y / 4) * 57, k)
            p.put(x, y, heap[1 + Math.floor(n * 2.99)], u * 0.6 + (n - 0.5) * 0.8, -0.6, 0.7)
          } else {
            const [v, rib] = [y - rim, (x - a) % 25]
            p.put(x, y, v < 6 ? bone[3] : foot - y < 4 ? bone[2] : rib < 4 ? bone[rib < 1 ? 1 : 2] : wall[hash(Math.floor((x - a) / 25) + Math.floor(v / 22) * 9, k) > 0.6 ? 1 : 2], rib < 1 ? -0.5 : rib === 3 ? 0.5 : 0, v < 6 ? -0.6 : 0.25, 0.9)
          }
        }
      }
    } }
  })
}

/* Hewn blocks with broken edges, lashed down. */
function blocks({ x0, x1, y0, y1, heap, bone, at }: Lot): Piece[] {
  return berths(x0, x1, about(x1 - x0, 88), 4).flatMap(([a, b], k) => berths(y0, y1, about(y1 - y0, 74), 3).map(([t0, f], q) => {
    const salt = k * 7 + q
    const t = t0 + Math.round(at(salt + 40) * 8)
    const [w, h, cut] = [b - a, f - t, 8 + at(salt + 60) * 14]
    const slope = 0.5 + at(salt + 80) * 0.8
    return { x0: a, x1: b, y0: t, y1: f, lay: (p: Plate) => {
      for (let y = Math.max(t, p.box.top); y < Math.min(f, p.box.top + p.box.h); y++) {
        for (let x = Math.max(a, p.box.left); x < Math.min(b, p.box.left + p.box.w); x++) {
          const [u, v] = [x - a, y - t]
          if (u + v < cut || w - u + v < cut * 0.7 || w - u + h - v < cut) {
            continue
          }
          const side = u * slope + v - (w * slope + h) * 0.36
          const split = Math.abs(side) < 1.2 || Math.abs((u * 0.8 - v * 1.3 + salt * 11) % 47) < 0.9
          const face = side < 0 ? 0 : v > h * 0.72 ? 2 : 1
          p.put(x, y, heap[split ? 3 : 3 - face], [-0.5, 0.25, 0.4][face], [-0.6, -0.1, 0.6][face], 0.75)
        }
      }
      for (const s of [0.28, 0.74]) {
        barIn(p, a + w * s, t + 2, a + w * s, f - 2, 4, bone[1])
      }
    } }
  }))
}

/* Trunks one over another, in straps. */
function logs({ x0, x1, y0, y1, bone, at }: Lot): Piece[] {
  return berths(x0, x1, about(x1 - x0, 190), 10).map(([a, b], k) => ({ x0: a, x1: b, y0, y1, lay: (p: Plate) => {
    berths(y0, y1, about(y1 - y0, 17), 0).forEach(([t, f], q) => {
      const n = k * 31 + q * 3
      const [from, to, r] = [a + Math.round(at(n + 90) * 12), b - Math.round(at(n + 91) * 12), (f - t) / 2]
      drumIn(p, from, to, t + r, r, r, (x, y) => (x - from < 4 || to - x < 5 ? WOOD[3] : WOOD[hash(Math.floor(x / 13) + (y - t) * 41, n) > 0.72 ? 1 : at(n + 92) > 0.5 ? 2 : 1]))
    })
    for (const s of [0.14, 0.5, 0.86]) {
      barIn(p, a + (b - a) * s, y0, a + (b - a) * s, y1 - 1, 6, bone[3])
    }
  } }))
}

/* Great reels of rope or pipe, seen from their side. */
function reels({ x0, x1, y0, y1, ink, bone, wall }: Lot): Piece[] {
  const ny = about(y1 - y0, 130)
  const high = (y1 - y0) / ny
  const nx = Math.max(1, Math.round((x1 - x0) / high))
  const r = Math.floor(Math.min(high, (x1 - x0) / nx) / 2 - 1)
  return berths(x0, x1, nx, 0).flatMap(([a, b], k) => berths(y0, y1, ny, 0).map(([t, f], q) => {
    const [x, y, rope] = [Math.round((a + b) / 2), Math.round((t + f) / 2), ink(k + q)]
    return { x0: x - r, x1: x + r, y0: y - r, y1: y + r, lay: (p: Plate) => {
      const { left, top, w, h } = p.box
      for (let j = Math.max(-r, top - y); j <= Math.min(r, top + h - 1 - y); j++) {
        for (let i = Math.max(-r, left - x); i <= Math.min(r, left + w - 1 - x); i++) {
          const far = Math.hypot(i, j)
          if (far > r) {
            continue
          }
          const spoke = Math.min(Math.abs(i), Math.abs(j)) < 3 && far > r * 0.2
          const c = far > r - 5 ? wall[3] : far < r * 0.2 ? bone[far < r * 0.1 ? 0 : 3] : spoke ? wall[2] : far > r * 0.86 ? wall[0] : rope[Math.floor(far / 3) % 3 === 0 ? 1 : 2]
          p.put(x + i, y + j, c, (i / r) * 0.35, (j / r) * 0.35, 0.95)
        }
      }
    } }
  }))
}

function clear({ x0, x1, y0, y1, bone, wall, water }: Lot): Piece[] {
  const high = y1 - y0
  return berths(x0, x1, about(x1 - x0, Math.max(90, high * 1.5)), 10).map(([a, b]) => {
    const [r, cap] = [high / 2, Math.min(high / 2, (b - a) * 0.4)]
    return { x0: a, x1: b, y0, y1, lay: (p: Plate) => {
      glass(p, a, b, y0 + r, (x) => r * Math.sqrt(Math.max(0, 1 - (Math.max(0, a + cap - x, x - (b - cap)) / cap) ** 2)), bone, water)
      for (const x of [a + cap, b - cap]) {
        barIn(p, x, y0 + 1, x, y1 - 1, 8, wall[3])
      }
    } }
  })
}

const PACKED: Record<Ware, (lot: Lot) => Piece[]> = { boxes, balls, drums, silos, bulk, blocks, logs, reels, clear }

/* Fills the hold that is number `k` of hers, and hangs what is in it from her frame. */
export function stow(d: Draft, { wares, order, inks, stripe }: Cargo, { at, z, from, far = false, ...box }: Hold, k: number): void {
  const { dress: { bone, shade, second, nature }, dice } = d
  const own = wares[order[k % order.length]]
  const dark = [...shade, shade[2]]
  const throwAt = (n: number): number => dice.at(800 + k * 173 + n)
  const pieces = PACKED[far ? FAR[own] : own]({
    ...box, ink: (n) => (far ? dark : inks[Math.floor(throwAt(n + 120) * inks.length * 0.999)]), stripe: (n) => (far || throwAt(n + 150) > 0.5 ? null : stripe),
    bone: far ? dark : bone, wall: far ? dark : second, heap: HEAPS[nature], water: nature === 'sea', hangs: from !== undefined, at: throwAt,
  })
  pieces.forEach((one, n) => {
    const when = clamp(at + (n / pieces.length) * 0.12, 0.02, 0.96)
    d.put(z, when, one, one.lay)
    if (from !== undefined && Math.abs(one.y0 - box.y0) < 20) {
      const xs = [0.22, 0.78].map((s) => Math.round(one.x0 + (one.x1 - one.x0) * s))
      const [y0, y1] = [Math.min(from, one.y0), Math.max(from, one.y0) + (one.y1 - one.y0) * 0.3]
      d.put(z - 1, when, { x0: xs[0] - 4, x1: xs[1] + 4, y0, y1 }, (p) => xs.forEach((x) => barIn(p, x, y0, x, y1, 6, far ? dark[1] : bone[2])))
    }
  })
}
