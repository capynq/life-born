import type { RGB } from '../../../base/math'
import type { Plate } from '../../look/plate'
import { ballIn, barIn } from '../../look/yard/clip'
import type { Body, Cell } from '../kit/body'
import { DEPTH, type Draft } from '../kit/draft'
import type { Dress } from '../kit/dress'
import { GLASS, SOOT } from '../kit/dress.constants'

/* The glass her folk look out of. */
export function bridge(d: Draft, body: Body, x: number, y: number, wide: number): void {
  d.put(DEPTH.on + 1, d.when(x), { x0: x - wide, y0: y - 12, x1: x + wide, y1: y + 12 }, (p) => {
    barIn(p, x - wide + 9, y, x + wide - 9, y, 19, d.dress.bone[1])
    barIn(p, x - wide + 10, y, x + wide - 10, y, 14, GLASS[0])
  })
  d.window(body, 'long', x, y, wide - 9, 5)
}

/* A round window in a strong ring. */
export function eye(d: Draft, body: Body, x: number, y: number, r: number): void {
  d.put(DEPTH.on + 1, d.when(x), { x0: x - r - 6, y0: y - r - 6, x1: x + r + 6, y1: y + r + 6 }, (p) => {
    ballIn(p, x, y, r + 6, () => d.dress.bone[1])
    ballIn(p, x, y, r + 1, () => GLASS[0])
  })
  d.window(body, 'round', x, y, r, r)
}

/* A garden of hers behind glass, in a frame. */
export function garden(d: Draft, body: Body, x: number, y: number, w: number, h: number): void {
  const round = w < h * 1.6
  d.put(DEPTH.on, d.when(x), { x0: x - w - 7, y0: y - h - 7, x1: x + w + 7, y1: y + h + 7 }, (p) => {
    for (const [more, ink] of [[5, d.dress.bone[2]], [2, GLASS[0]]] as const) {
      if (!round) {
        barIn(p, x - w - more, y, x + w + more, y, (h + more) * 2 + 1, ink)
        continue
      }
      const [a, b] = [w + more, h + more]
      for (let j = -b; j <= b; j++) {
        const far = a * Math.sqrt(1 - (j / b) ** 2)
        for (let i = -Math.floor(far); i <= far; i++) {
          p.put(x + i, y + j, ink, i / a, j / b, 0.6)
        }
      }
    }
  })
  d.window(body, 'garden', x, y, w, h)
}

/* A row of small lit windows: some folk sleep. */
export function row(d: Draft, body: Body, [x0, x1, y, by]: readonly [number, number, number, number], skip = 0.22): void {
  for (let x = x0, n = 0; x < x1; x += by, n++) {
    if (d.dice.at(400 + n + y) > skip) {
      d.window(body, 'round', x, y, 4, 4)
    }
  }
}

/* A hoop about her, where one part of her ends. */
export function hoop(p: Plate, { second }: Dress, x: number, y: number, r: number, wide = 9): void {
  for (let a = -1.57; a < 1.57; a += 0.7 / r) {
    const [q, c] = [Math.sin(a), Math.cos(a)]
    for (let e = 0; e < wide; e++) {
      p.put(x + e, y + q * (r + 2), second[e < 1 || e > wide - 2 ? 0 : 2], (e - wide / 2) * 0.12, q, c)
    }
  }
}

/* A little ship that is built in or under her, half of it in its plates. */
export function child(d: Draft, [x0, x1, y, r]: readonly [number, number, number, number], at = 0.56): void {
  const { dress: { skin, dyes, bone } } = d
  const half = (x: number): number => r * Math.sin(Math.PI * Math.min(1, 0.12 + ((x - x0) / (x1 - x0)) * 0.8)) ** 0.7
  d.put(DEPTH.within + 4, at, { x0, y0: y - r - 2, x1, y1: y + r + 2 }, (p) => {
    const to = x0 + (x1 - x0) * 0.56
    for (let x = Math.max(x0, p.box.left); x < Math.min(x1, p.box.left + p.box.w); x++) {
      const h = half(x)
      const u = x - x0
      const clad = x < to + ((u >> 4) % 3) * 9
      for (let j = -Math.floor(h); j < h; j++) {
        const v = j / h
        if (clad || u % 22 < 3 || Math.abs(Math.abs(v) - 0.55) < 0.05 || Math.abs(v) > 0.93) {
          p.put(x, y + j, clad ? (u < 26 ? dyes.mid : skin[u % 22 < 1 ? 0 : 1 + (((u / 22) ^ (j >> 4)) & 1)]) : bone[2], 0, v, Math.sqrt(1 - v * v))
        }
      }
    }
    ballIn(p, x0 + 46, y - r * 0.2, 7, () => SOOT[0])
  })
  d.light(at + 0.04, 'round', x0 + 46, Math.round(y - r * 0.2), 6, 6)
}

/* An ink that is painted over another here and there. */
export const over = (first: (at: Cell) => RGB | null, then: (at: Cell) => RGB) => (at: Cell): RGB => first(at) ?? then(at)
