import { clamp, hash, type RGB } from '../../../base/math'
import { ballIn, drumIn, touches, towerIn } from '../../look/yard/clip'
import type { Plate } from '../../look/plate'
import { shadeOf } from '../../look/shapes'

type Ramp = readonly RGB[]
export const dim = (c: RGB, by: number): RGB => [Math.min(255, c[0] * by), Math.min(255, c[1] * by), Math.min(255, c[2] * by)]

/* Something round that lies along her: from where to where, its middle, and its girth. */
export interface Round { x0: number; x1: number; y: number; r: number }
/* Something round that is wider at one end. */
export interface Taper { x0: number; x1: number; y: number; r0: number; r1: number }

/* The skin of a drum: rings of plates, with a belt if it has one, and a strong band at each end. */
export function drumSkin({ x0, x1, y, r }: Round, ink: Ramp, wide: number, belt: RGB | null, salt: number) {
  return (x: number, j: number): RGB => {
    const [u, v] = [x - x0, clamp((j - y + 0.5) / r, -1, 1)]
    const ring = Math.floor(u / wide)
    const at = (Math.asin(v) + 2) * Math.max(1.2, r / 34) + (ring % 2) * 0.5
    if (u < 4 || x1 - x < 5) {
      return ink[u === 3 || x1 - x === 4 ? 0 : 3]
    }
    const c = belt !== null && v > -0.16 && v < 0.12 ? belt : shadeOf(ink, ring * 31 + Math.floor(at), salt, 1)
    return u % wide < 1 || (at % 1) * 34 * Math.max(0.3, Math.sqrt(1 - v * v)) < 1.1 ? dim(c, 0.55) : c
  }
}

/* A tank with round ends, held by two hoops. */
export function tank(p: Plate, { x0, x1, y: at, r }: Round, ink: Ramp, belt: RGB | null, bone: Ramp): void {
  const y = Math.floor(at)
  const cap = Math.min(r * 0.7, (x1 - x0) * 0.3)
  if (!touches(p, x0, y - r, x1, y + r, 2)) {
    return
  }
  const salt = Math.floor(x0 + y * 3)
  const skin = drumSkin({ x0: x0 - 40, x1: x1 + 40, y, r }, ink, 24, belt, salt)
  const { left, w, top, h } = p.box
  for (let x = Math.max(Math.floor(x0), left); x < Math.min(x1, left + w); x++) {
    const u = Math.max(0, x0 + cap - x, x - (x1 - cap)) / cap
    const R = r * Math.sqrt(Math.max(0, 1 - u * u))
    const lean = x < x0 + cap ? -u : u
    const hoop = Math.abs(x - (x0 + cap + 3)) < 2.5 || Math.abs(x - (x1 - cap - 3)) < 2.5
    for (let j = Math.max(-Math.floor(R), top - y); j < Math.min(R, top + h - y); j++) {
      const v = clamp((j + 0.5) / r, -1, 1)
      p.put(x, y + j, hoop ? bone[2] : skin(x, y + j), lean, v, Math.sqrt(Math.max(0.02, 1 - v * v - u * u)))
    }
  }
}

/* A ball of plates between lines from pole to pole, with a belt about its middle. */
export function globe(p: Plate, x: number, y: number, r: number, ink: Ramp, belt: RGB | null, upright = false): void {
  const salt = Math.floor(x * 7 + y)
  const n = Math.max(2, Math.round(r / 14))
  ballIn(p, x, y, r, (i, j) => {
    const [a, b] = upright ? [(j - y) / r, (i - x) / r] : [(i - x) / r, (j - y) / r]
    const lat = Math.asin(clamp(b, -1, 1)) / Math.PI + 0.5
    const lon = Math.asin(clamp(a / Math.max(0.05, Math.sqrt(1 - b * b)), -1, 1)) / Math.PI + 0.5
    const [q, k] = [lat * n, lon * n * 1.3]
    if (belt !== null && Math.abs(b) < 0.1) {
      return belt
    }
    const c = shadeOf(ink, Math.floor(q) * 9 + Math.floor(k), salt, 1)
    return (q % 1) * (r / n) * 2 < 1.2 || (k % 1) * (r / n) * 1.6 * Math.sqrt(1 - b * b) < 1 ? dim(c, 0.55) : c
  })
}

/* A drum with a collar at each end. */
export function drumOf(p: Plate, { x0, x1, y, r0, r1 }: Taper, ink: Ramp, belt: RGB | null = null, wide = 22): void {
  drumIn(p, x0, x1, Math.floor(y), r0, r1, drumSkin({ x0, x1, y, r: Math.max(r0, r1) }, ink, wide, belt, Math.floor(x0)))
}

/* A drum that stands upright: decks one over another, and a collar at each end. */
export function tower(p: Plate, { x, y0, y1, r }: { x: number; y0: number; y1: number; r: number }, ink: Ramp, belt: RGB | null, deck = 26): void {
  if (!touches(p, x - r, y0, x + r, y1)) {
    return
  }
  towerIn(p, x, y0, y1, r, (i, j) => {
    const [u, v] = [clamp((i - x + 0.5) / r, -1, 1), j - y0]
    if (v < 5 || y1 - j < 6) {
      return ink[v === 4 || y1 - j === 5 ? 0 : 3]
    }
    const at = (Math.asin(u) + 2) * 1.7 + (Math.floor(v / deck) % 2) * 0.5
    const c = belt !== null && v > 14 && v < 26 ? belt : shadeOf(ink, Math.floor(v / deck) * 17 + Math.floor(at), Math.floor(x), 1)
    return v % deck < 2 ? dim(c, 0.5) : (at % 1) * (r / 1.7) * Math.sqrt(1 - u * u) < 1 ? dim(c, 0.6) : c
  })
}

/* A box for freight: ribbed walls, posts at its corners, a stripe of its owner. */
export function crate(p: Plate, x0: number, y0: number, x1: number, y1: number, ink: Ramp, stripe: RGB | null): void {
  if (!touches(p, x0, y0, x1, y1)) {
    return
  }
  const { left, top, w, h } = p.box
  const worn = Math.floor(x0 * 3 + y0)
  for (let y = Math.max(Math.ceil(y0), top); y < Math.min(y1, top + h); y++) {
    for (let x = Math.max(Math.ceil(x0), left); x < Math.min(x1, left + w); x++) {
      const [u, v] = [x - x0, y - y0]
      const [ru, rv] = [x1 - 1 - x, y1 - 1 - y]
      const post = u < 4 || ru < 4 || v < 4 || rv < 4
      const wave = u % 7
      const c = post ? ink[u === 0 || rv === 0 || ru === 0 ? 0 : 3] : stripe !== null && v > 9 && v < 17 ? stripe : ink[wave < 1 ? 0 : hash(Math.floor(u / 7) + worn, 5) > 0.75 ? 1 : 2]
      p.put(x, y, c, post ? 0 : (wave - 3) * 0.16, v < 4 ? -0.7 : rv < 4 ? 0.7 : -0.1, 0.9)
    }
  }
}

/* A bell of her machine: it widens toward its mouth, and one sees a little way in. */
export function bell(p: Plate, { x0: x, x1, y, r0, r1 }: Taper, ink: Ramp, ring: RGB): void {
  const long = x1 - x
  if (!touches(p, x, y - r1, x + long, y + r1, 2)) {
    return
  }
  const { left, w } = p.box
  for (let i = Math.max(0, Math.floor(left - x) - 1); i < Math.min(long, left + w - x + 1); i++) {
    const t = i / long
    const r = r0 + (r1 - r0) * Math.sqrt(t)
    for (let j = -r; j <= r; j++) {
      const v = clamp(j / r, -1, 1)
      const c = long - i < 6 ? ink[3] : t < 0.12 ? ring : i % 17 < 2 ? ink[2] : ink[1]
      p.put(x + i, y + j, c, -0.25, v, Math.sqrt(1 - v * v) + 0.12)
    }
  }
}

/* A nozzle with flat sides, wide and low. */
export function slot(p: Plate, { x0: x, x1, y, r: half }: Round, ink: Ramp, ring: RGB): void {
  const long = x1 - x
  if (!touches(p, x, y - half, x + long, y + half, 2)) {
    return
  }
  for (let i = 0; i < long; i++) {
    const r = half * (0.72 + (0.28 * i) / long)
    for (let j = -r; j < r; j++) {
      const v = j / r
      const c = i > long - 5 ? ink[3] : i < 7 ? ring : Math.floor(v * 4 + 8) !== Math.floor((v - 1.6 / r) * 4 + 8) ? ink[0] : ink[i % 21 < 2 ? 1 : 2]
      p.put(x + i, y + j, c, -0.2, v < -0.5 ? -0.8 : v > 0.5 ? 0.8 : 0, 0.8)
    }
  }
}
