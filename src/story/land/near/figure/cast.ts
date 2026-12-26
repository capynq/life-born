import { packed, type RGB } from '../../../base/math'
import type { SunWay } from '../../ground/ground'
import { FORE } from '../../ground/ground.constants'
import type { Here } from '../../here'
import type { NearScreen, Sheet } from '../nearScreen'
import { hiddenBy } from './hidden'

/* How a figure throws its shadow: `x` and `y` how far for each cell of its height, `long` how high it is, how wide its body and its head are, and how flat it lies. */
export interface Throws {
  readonly x: number
  readonly y: number
  readonly long: number
  readonly body: number
  readonly head: number
  readonly flat: number
}

/* Where along the shadow the middle of the head is. */
const HEAD_AT = 0.84
/* As many ways to throw one as are kept, each in every fineness. */
const KEPT = 8

interface Cast extends Sheet {
  readonly left: number
  readonly top: number
}

const casts = new Map<string, Map<number, Cast>>()
/* The one that is partly hidden, made anew each time. */
const part = { cells: new Uint32Array(0) }

interface Way {
  far: number
  deep: number
  throws: Throws
  ink: number
}
/* What each of them is made from. */
const ways = new Map<string, Way>()

function castOf(fine: number, way: Way): Cast {
  const { far, deep, throws: { body, head, flat }, ink } = way
  const key = `${Math.round(far * 4)},${Math.round(deep * 4)},${body},${head},${flat},${ink}`
  const all = casts.get(key) ?? new Map<number, Cast>()
  if (!casts.has(key)) {
    if (casts.size >= KEPT) {
      casts.clear()
      ways.clear()
    }
    casts.set(key, all)
    ways.set(key, way)
  }
  const made = all.get(fine) ?? cast(fine, way)
  all.set(fine, made)
  return made
}

/* Makes one more of those that were seen, for a fineness that is still to come; false when all are there. */
export function castAhead(fine: number): boolean {
  for (const [key, way] of ways) {
    const all = casts.get(key)
    if (all !== undefined && !all.has(fine)) {
      all.set(fine, cast(fine, way))
      return true
    }
  }
  return false
}

function cast(fine: number, { far, deep, throws: { body, head, flat }, ink }: Way): Cast {
  const left = Math.floor(Math.min(0, far) - head) * fine
  const top = Math.floor(Math.min(0, deep) - head) * fine
  const w = Math.ceil(Math.max(0, far) + head) * fine - left
  const h = Math.ceil(Math.max(0, deep) + head) * fine - top
  const cells = new Uint32Array(w * h)
  const all = far * far + deep * deep || 1
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const [px, py] = [(left + i + 0.5) / fine, (top + j + 0.5) / fine]
      const k = Math.min(1, Math.max(0, (px * far + py * deep) / all))
      if (Math.hypot(px - far * k, (py - deep * k) / flat) < body || Math.hypot(px - far * HEAD_AT, (py - deep * HEAD_AT) / flat) < head) {
        cells[j * w + i] = ink
      }
    }
  }
  return { w, h, cells, left, top }
}

export const shadeInk = (c: RGB, a: number): number => ((Math.round(a * 255) << 24) | (packed(c[0], c[1], c[2]) & 0xffffff)) >>> 0

/* The shadow of one who stands on (x, y) in `row`, as far as nothing nearer hides the ground it lies on. */
export function paintCast(p: NearScreen, here: Here, { x, y, row }: { x: number; y: number; row: number }, sun: SunWay, throws: Throws, ink: number, share: number): void {
  const { fine } = p
  const far = -sun.x * throws.x * throws.long
  const deep = -sun.y * throws.y * FORE * throws.long
  const s = castOf(fine, { far, deep, throws, ink })
  const lost = [0, 0.35, 0.7, 1].some((k) => here.hides(Math.round(x + far * k), Math.round(y + deep * k), row))
  p.blit(x, y, s.left + (fine >> 1), s.top + (fine >> 1), lost ? shown(s, fine, hiddenBy(here, x, y, row)) : s, share)
}

function shown({ w, h, cells, left, top }: Cast, fine: number, hides: ReturnType<typeof hiddenBy>): Sheet {
  if (part.cells.length < w * h) {
    part.cells = new Uint32Array(w * h)
  }
  const cut = part.cells
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const c = cells[j * w + i]
      cut[j * w + i] = c !== 0 && !hides((left + i + 0.5) / fine, (top + j + 0.5) / fine, i, j) ? c : 0
    }
  }
  return { w, h, cells: cut }
}
