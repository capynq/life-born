import { hash32 } from '../sim/rng'
import { BakedTable } from './bakedTable'
import { B_CRIT, deflection } from './closeHoleOrbit'
import { invertLens, LENS_DISTANCE, type HoleLens } from './closeHoleLens'
import type { Framebuffer } from './framebuffer'
import { crossFade } from './holeGas'
import { C } from './palette'
import { CALM_S, DUST_GLOW, FAR_STARS, HOLE_REACH } from './remnant.constants'
import { band, bell, ease01, lit, TAU, thr, wrap01 } from './remnantPaint'

/* What a quiet hole shows is the sky behind it. The page's own starfield is bent by the lens where it is drawn (Starfield with CloseHole.plotStar); this adds what that field is too thin to show: the far light between the stars wrapped round the hole, and a few far stars that drift behind it, each drawn as its two images, a whole ring when it passes straight behind. On the map, where the lens is a pixel wide, a few arcs of light circle the rim instead. Everything is in shadow radii, so it is one picture at every size. */

const REACH = 5.2
const RATIO_STEPS = 512
const RATIO_SLICE = 16
const TILE = 128
const TILE_MASK = TILE - 1
const TILE_PER_RADIUS = 18
const FAR = 900
const LANE_WIDTH = 26
const LANE_LIGHT = 0.62
const LANE_ROWS = 48
const DRIFT = 34
const DUST_DIM = 0.92
const STAR_COUNT = 110
const STAR_SPREAD = { x: 12.5, y: 11.25, drift: 1.42 }
const HEROES = [1.5 / 24, -2.4 / 24, 3.2 / 24] as const
const HERO_DRIFT = 20 / 24
const ARC = { hero: 2.2, star: 0.45 }
const FAR_IMAGE = 1.5
const INNER_IMAGE = 1.22
const SMALL_ARCS = [
  { at: 0, half: 0.62, bright: C.starWhiteBlue, dim: C.starBlue },
  { at: 2.6, half: 0.3, bright: C.haze, dim: C.steel },
  { at: 4.2, half: 0.16, bright: C.steel, dim: C.slate },
] as const
const SMALL_ARC = { perPx: 1.35, plus: 1.5, core: 0.45 }

function latticeNoise(n: number, seed: number): (x: number, y: number) => number {
  const grid = Float32Array.from({ length: n * n }, (_, k) => hash32(seed + (k % n) * 977, Math.floor(k / n)) / 4294967296)
  return (x, y) => {
    const i = Math.floor(x)
    const j = Math.floor(y)
    const p = ease01(0, 1, x - i)
    const q = ease01(0, 1, y - j)
    const top = grid[(j % n) * n + (i % n)] * (1 - p) + grid[(j % n) * n + ((i + 1) % n)] * p
    const low = grid[((j + 1) % n) * n + (i % n)] * (1 - p) + grid[((j + 1) % n) * n + ((i + 1) % n)] * p
    return top * (1 - q) + low * q
  }
}

/* A seamless tile of cloudy light. */
function* bakeDust(): Generator<void, Float32Array> {
  const [wide, mid, fine] = [latticeNoise(8, 3), latticeNoise(16, 7), latticeNoise(32, 9)]
  const made = new Float32Array(TILE * TILE)
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      made[y * TILE + x] = wide(x / 16, y / 16) * 0.55 + mid(x / 8, y / 8) * 0.3 + fine(x / 4, y / 4) * 0.15 - 0.5
    }
    yield
  }
  return made
}

/* The lens at every size: source radius over image radius, by image radius in shadow radii from 1 to REACH. It reads the photon orbits (closeHoleOrbit), a far costlier table that remnantTables bakes first. */
function* bakeRatio(): Generator<void, Float32Array> {
  const made = new Float32Array(RATIO_STEPS + 1)
  for (let k = 0; k <= RATIO_STEPS; k++) {
    const b = B_CRIT * (1 + ((REACH - 1) * Math.max(k, 0.5)) / RATIO_STEPS)
    made[k] = 1 - (LENS_DISTANCE * deflection(b)) / b
    if (k % RATIO_SLICE === 0) {
      yield
    }
  }
  return made
}

export const DUST = new BakedTable(bakeDust)
export const LENS_RATIO = new BakedTable(bakeRatio)

const LANE = Float32Array.from({ length: LANE_ROWS + 1 }, (_, k) => LANE_LIGHT * bell(k / LANE_WIDTH))
const EDGE = Float32Array.from({ length: RATIO_STEPS + 1 }, (_, k) => DUST_DIM * (1 - ease01(0.5, 1, (1 + ((REACH - 1) * k) / RATIO_STEPS) / REACH)))

export interface SkyFrame {
  cx: number
  cy: number
  shadowPx: number
  axis: number
  time: number
  share: number
}

const fade = { a: 0, b: 0, cycleA: 0, cycleB: 0, wa: 1, wb: 0 }

/* Where each lit pixel round the hole looks to: its place from the centre, its spot in the dust tile and how bright the band is there. It holds for one size and axis, so a hole that rests on the screen pays only for the dust that drifts through it. The last VIEWS_KEPT are kept (map holes, the close-up and the card differ in size), in at most CELLS_KEPT cells of 14 bytes, or one view's if that alone is larger. */
interface FarView {
  size: number
  axis: number
  count: number
  dx: Int16Array
  dy: Int16Array
  along: Int16Array
  line: Int32Array
  light: Float32Array
}

const AXIS_STEPS = 720 / TAU
const LEAST_LIGHT = 0.06
/* Below this light the ramp gives its first two shades, which are the empty sky. */
const DARKEST = 0.12
const VIEWS_KEPT = 4
const CELLS_KEPT = 1_200_000
/* Least recently drawn first. */
const views: FarView[] = []
let viewsBuilt = 0

function cellsHeld(): number {
  return views.reduce((sum, v) => sum + v.dx.length, 0)
}

export function farViewStats(): { builds: number; cells: number; kept: number } {
  return { builds: viewsBuilt, cells: cellsHeld(), kept: views.length }
}

/* A view to fill, with room for `room` cells: the one drawn longest ago once no more may be kept. */
function spareView(room: number): FarView {
  const recycle = views.length >= VIEWS_KEPT || (views.length > 0 && cellsHeld() + room > CELLS_KEPT)
  const v = (recycle ? views.shift() : undefined) ?? { size: 0, axis: 0, count: 0, dx: new Int16Array(0), dy: new Int16Array(0), along: new Int16Array(0), line: new Int32Array(0), light: new Float32Array(0) }
  if (v.dx.length < room) {
    v.dx = new Int16Array(room)
    v.dy = new Int16Array(room)
    v.along = new Int16Array(room)
    v.line = new Int32Array(room)
    v.light = new Float32Array(room)
  }
  views.push(v)
  while (views.length > 1 && cellsHeld() > CELLS_KEPT) {
    views.shift()
  }
  return v
}

function farView(r: number, axis: number): FarView {
  const turned = Math.round(axis * AXIS_STEPS)
  const hit = views.findIndex((v) => v.size === r && v.axis === turned)
  if (hit >= 0) {
    const [found] = views.splice(hit, 1)
    views.push(found)
    return found
  }
  const bend = LENS_RATIO.get()
  const half = Math.ceil(r * REACH) + 1
  const v = spareView(4 * half * half)
  viewsBuilt++
  const k = TILE_PER_RADIUS / r
  const c = -Math.sin(turned / AXIS_STEPS) * k
  const s = Math.cos(turned / AXIS_STEPS) * k
  const R = r * REACH
  const stepOf = RATIO_STEPS / ((REACH - 1) * r)
  const rim = (r + 0.5) * (r + 0.5)
  let n = 0
  for (let j = -half; j < half; j++) {
    const dy = j + 0.5
    const w = Math.sqrt(Math.max(0, R * R - dy * dy))
    for (let i = Math.ceil(-w); i < w; i++) {
      const dx = i + 0.5
      const d2 = dx * dx + dy * dy
      if (d2 < rim) {
        continue
      }
      const at = Math.min(RATIO_STEPS, ((Math.sqrt(d2) - r) * stepOf) | 0)
      const p = bend[at]
      const sy = (dy * c - dx * s) * p
      const lane = Math.abs(sy) | 0
      const sx = (dx * c + dy * s) * p
      if (lane >= LANE_ROWS || sx > FAR || sx < -FAR || LANE[lane] * EDGE[at] < LEAST_LIGHT) {
        continue
      }
      v.dx[n] = i
      v.dy[n] = j
      v.along[n] = Math.floor(sx)
      v.line[n] = (Math.floor(sy) & TILE_MASK) * TILE
      v.light[n] = LANE[lane] * EDGE[at]
      n++
    }
  }
  v.size = r
  v.axis = turned
  v.count = n
  return v
}

export function drawFarLight(fb: Framebuffer, f: SkyFrame): void {
  const dust = DUST.get()
  const v = farView(f.shadowPx, f.axis)
  crossFade(f.time, fade)
  const driftA = Math.round((fade.a - 0.5) * DRIFT) + (hash32(fade.cycleA, 3) & TILE_MASK) + 64 * TILE
  const driftB = Math.round((fade.b - 0.5) * DRIFT) + (hash32(fade.cycleB, 5) & TILE_MASK) + 64 * TILE
  const { wa, wb } = fade
  for (let k = 0; k < v.count; k++) {
    const x = f.cx + v.dx[k]
    const y = f.cy + v.dy[k]
    if (x < 0 || y < 0 || x >= fb.width || y >= fb.height) {
      continue
    }
    const n = dust[v.line[k] + ((v.along[k] + driftA) & TILE_MASK)] * wa + dust[v.line[k] + ((v.along[k] + driftB) & TILE_MASK)] * wb + 0.5
    const light = v.light[k] * f.share * (0.2 + 2.3 * n * n)
    if (light < DARKEST) {
      continue
    }
    const color = band(DUST_GLOW, light, x, y, 0.9)
    if (color > C.abyss) {
      fb.pixels[y * fb.width + x] = color
    }
  }
}

function drawImage(fb: Framebuffer, f: SkyFrame, rho: number, angle: number, arc: number, light: number, hero: boolean, color: number): void {
  const steps = Math.max(0, Math.ceil(arc * rho * 1.6))
  for (let k = -steps; k <= steps; k++) {
    const e = steps === 0 ? 0 : k / steps
    const v = light * (1 - 0.75 * e * e)
    const x = Math.floor(f.cx + rho * Math.cos(angle + e * arc))
    const y = Math.floor(f.cy + rho * Math.sin(angle + e * arc))
    if (v * 1.25 * f.share > thr(x, y)) {
      const ink = hero ? (v > 0.55 ? C.starWhiteBlue : v > 0.3 ? C.starBlue : C.steel) : v > 0.6 ? color : C.slate
      lit(fb, x, y, ink, 0)
    }
  }
}

export function drawFarStars(fb: Framebuffer, lens: HoleLens, f: SkyFrame): void {
  const r = f.shadowPx
  const scale = lens.rhoC / r
  const c = -Math.sin(f.axis)
  const s = Math.cos(f.axis)
  const t = f.time / CALM_S
  for (let i = 0; i < STAR_COUNT + HEROES.length; i++) {
    const hero = i >= STAR_COUNT
    const q = wrap01(t + (hero ? (i - STAR_COUNT) / HEROES.length : hash32(77, i) / 4294967296))
    const light = Math.min(1, 6 * Math.min(q, 1 - q))
    const u = (hero ? 0 : (hash32(78, i) / 4294967296 - 0.5) * STAR_SPREAD.x) + (q - 0.5) * (hero ? HERO_DRIFT : STAR_SPREAD.drift)
    const v = hero ? HEROES[i - STAR_COUNT] : (hash32(79, i) / 4294967296 - 0.5) * STAR_SPREAD.y
    const a = u * c - v * s
    const b = u * s + v * c
    const y = Math.hypot(a, b)
    if (y < 0.002) {
      continue
    }
    const angle = Math.atan2(b, a)
    const arc = Math.min(Math.PI, ((hero ? ARC.hero : ARC.star) * Math.max(0.35, r / 24)) / (y * r))
    const color = FAR_STARS[hash32(80, i) % FAR_STARS.length]
    const outer = invertLens(lens, y * r * scale) / scale
    if (outer <= r * HOLE_REACH.disc) {
      drawImage(fb, f, outer, angle, arc, light, hero, color)
    }
    if (hero || y <= FAR_IMAGE) {
      const inner = invertLens(lens, -y * r * scale) / scale
      if (inner >= r * INNER_IMAGE + 1) {
        drawImage(fb, f, inner, angle + Math.PI, arc, light, hero, color)
      }
    }
  }
}

/* The lensing of a hole a few pixels wide. */
export function drawSmallArcs(fb: Framebuffer, f: SkyFrame): void {
  const R = Math.max(1, f.shadowPx) * SMALL_ARC.perPx + SMALL_ARC.plus
  const turn = (f.time / CALM_S) * TAU + f.axis
  for (const arc of SMALL_ARCS) {
    for (let q = -arc.half; q <= arc.half; q += 0.5 / R) {
      const x = Math.floor(f.cx + R * Math.cos(turn + arc.at + q))
      const y = Math.floor(f.cy + R * Math.sin(turn + arc.at + q))
      if (f.share > thr(x, y)) {
        lit(fb, x, y, Math.abs(q) < arc.half * SMALL_ARC.core ? arc.bright : arc.dim, 0)
      }
    }
  }
}
