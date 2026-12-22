import type { Framebuffer } from './framebuffer'
import { PALETTE_RGB } from './palette'
import { drawDebris } from './plateDebris'
import { hotInk, innerInks, outerInks } from './plateInk'
import { ANTIPODE, CELLS, layoutOf } from './plateLattice'
import { PLATE_TABLES } from './plateTables'
import {
  BEVEL_LIFT,
  BEVEL_PX,
  DETAIL_BAND,
  DISC_HALF,
  DISC_LON_BITS,
  DISC_SUB_BITS,
  FRAME_AHEAD,
  FRAME_SEAM_REACH,
  GROOVE_DROP,
  GROOVE_PX,
  HOT_GLOW,
  HOT_REACH,
  INNER_BASE,
  INNER_DERELICT,
  INNER_FALL,
  INNER_GLOW,
  INNER_GLOW_DERELICT,
  INNER_GROOVE,
  INNER_SEAM,
  INNER_SEAM_REACH,
  INNER_SPREAD,
  FACE_FULL_R,
  FRAME,
  HOLE,
  HOLE_LEVEL,
  LAMP_PX,
  RANK_ROWS,
  RIM,
  SEAM,
  MAP_EDGE_SCALE,
  MAP_EDGE_STEPS,
  MAP_LON_BITS,
  OUTER_BASE,
  OUTER_LIT,
  OUTER_SPREAD,
  PANEL_DROP,
  PANEL_PX,
  PLATE_COUNT,
  PLATE_LIGHT,
  PLATE_ROLL,
  PLATE_TILT,
  PLATE_TURN,
  PLATES_WHOLE,
  RIM_HOT_REACH,
  RIM_SEAMS,
  SEAM_BASE,
  SEAM_FALL,
  SEAM_GLOW,
  SEAM_GLOW_EDGE,
  SEAM_LIT_FROM,
  SEAM_LIT_TO,
  SEAM_PER_R,
  SEAM_PX,
  SEAM_SMALL,
  SOFT,
} from './plates.constants'

/* One swarm's plates: the share built (0 to 1), the people's hue (-1 for a derelict), the star's id, which fixes the layout, the civ clock's seconds it has turned, and the star's tone. */
export interface PlateLook {
  swarm: number
  hue: number
  seed: number
  spin: number
  tone: number
}

/* The two suns of a close pair inside one swarm, from the plates' centre, and the second's radius: each lights the plates near it. */
export interface PlateSuns {
  ax: number
  ay: number
  bx: number
  by: number
  r: number
}

interface PlateSun {
  x: number
  y: number
  r: number
}

const TAU = 2 * Math.PI
const SIDE = 2 * DISC_HALF
const LON_MASK = (1 << DISC_LON_BITS) - 1
const PAL = Float32Array.from(PALETTE_RGB, (v) => v / 255)

/* What a texel of the plate map means for this swarm now, by its packed value (cell and distance from the seam). Outside: two inks and how many of the 16 dither ranks take the second, as lo | hi << 8 | ranks << 16, or one of the marks SEAM, RIM, HOLE and FRAME (HOLE and under: no plate in the way). Inside, by the texel of the point opposite, which is what the far pass reads: the level before the fall toward the rim, HOLE_LEVEL where no plate stands. */
const outside = new Int32Array(PLATE_COUNT * MAP_EDGE_STEPS)
const inside = new Float32Array(PLATE_COUNT * MAP_EDGE_STEPS)

/* The bands a plate is shaded in from its seam to its middle, as the edge step each ends at: they depend on the radius alone. */
const ends = { seam: 0, wall: 0, rim: 0, bevel: 0, groove: 0, panelFrom: 0, panelTo: 0, lamp: 0, frame: 0 }

let columns = new Int32Array(0)
/* The near texel of each pixel of the disc's square, kept by the far pass for the near one of the same swarm. */
let nearTexels = new Uint16Array(0)
let nearKept = false

let R = 0
/* The sun that lights the left of each row and the one that lights the right: the same one, but for a close pair. */
let left: PlateSun = { x: 0, y: 0, r: 0 }
let right = left
let dim16 = 16
let share = 0
let whole = false
let detail = 0
let shift = 0
let inner: readonly number[] = []
let outer: readonly number[] = []
let hot = 0
let derelict = false
let look: PlateLook = { swarm: 0, hue: -1, seed: 0, spin: 0, tone: 0 }

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function unitOf(v: number, from: number, to: number): number {
  return Math.min(1, Math.max(0, (v - from) / (to - from)))
}

function packShade(ramp: readonly number[], level: number, soft: number): number {
  const s = Math.min(0.9999, Math.max(0, level)) * (ramp.length - 1)
  const i = Math.floor(s)
  const f = Math.min(1, Math.max(0, (s - i - 0.5) / soft + 0.5))
  return ramp[i] | (ramp[i + 1] << 8) | (Math.round(f * 16) << 16)
}

function stepAt(px: number): number {
  return Math.min(MAP_EDGE_STEPS, Math.max(0, Math.round((px / R) * MAP_EDGE_SCALE)))
}

function placeBands(): void {
  const seam = Math.min(SEAM_PX[1], Math.max(Math.min(SEAM_PX[0], R * SEAM_SMALL), R / SEAM_PER_R))
  ends.seam = stepAt(seam)
  ends.wall = stepAt(seam * INNER_SEAM_REACH)
  ends.rim = derelict ? ends.seam : stepAt(seam * mix(1, RIM_SEAMS, detail))
  ends.bevel = Math.max(ends.rim, stepAt(BEVEL_PX))
  ends.groove = Math.max(ends.rim, stepAt(GROOVE_PX))
  const face = Math.max(1, R / FACE_FULL_R)
  ends.panelFrom = stepAt(PANEL_PX[0] * face)
  ends.panelTo = stepAt(PANEL_PX[0] * face + PANEL_PX[1] - PANEL_PX[0])
  ends.lamp = stepAt(LAMP_PX * face)
  ends.frame = Math.max(1, stepAt(seam * FRAME_SEAM_REACH))
}

function shadePlate(k: number, face: number, wall: number, lamp: boolean): void {
  const o = k * MAP_EDGE_STEPS
  const end = o + MAP_EDGE_STEPS
  const w = ANTIPODE[k] * MAP_EDGE_STEPS
  const soft = mix(SOFT[0], SOFT[1], detail)
  outside.fill(packShade(outer, face, soft), o + ends.rim, end)
  outside.fill(SEAM, o, o + ends.seam)
  outside.fill(RIM, o + ends.seam, o + ends.rim)
  inside.fill(wall, w + ends.wall, w + MAP_EDGE_STEPS)
  inside.fill(INNER_SEAM - (derelict ? INNER_DERELICT : 0), w, w + ends.wall)
  if (detail === 0) {
    return
  }
  outside.fill(packShade(outer, face + BEVEL_LIFT * detail, soft), o + ends.rim, o + ends.bevel)
  outside.fill(packShade(outer, face - GROOVE_DROP * detail, soft), o + ends.bevel, o + ends.groove)
  outside.fill(packShade(outer, face - PANEL_DROP * detail, soft), o + ends.panelFrom, o + ends.panelTo)
  inside.fill(wall - INNER_GROOVE * detail, w + ends.bevel, w + ends.groove)
  if (lamp) {
    outside.fill(derelict ? 0 : outer[4] | (outer[4] << 8), o + ends.lamp, end)
  }
}

/* Sets up the plates of one swarm at radius `radius` round a star `corePx` across its half (or round a pair, `corePx` the first's), for the drawFarPlates and drawNearPlates that follow: which plates stand, and the shade of each. `dim` thins the whole by dither. */
export function aimPlates(next: PlateLook, radius: number, corePx: number, dim = 1, pair: PlateSuns | null = null): void {
  PLATE_TABLES.finish()
  nearKept = false
  look = next
  R = Math.max(1, Math.round(radius))
  const first = { x: pair?.ax ?? 0, y: pair?.ay ?? 0, r: corePx }
  const second = pair === null ? first : { x: pair.bx, y: pair.by, r: pair.r }
  left = first.x <= second.x ? first : second
  right = left === first ? second : first
  dim16 = Math.round(Math.min(1, Math.max(0, dim)) * 16)
  derelict = next.hue < 0
  share = Math.min(1, next.swarm)
  whole = share >= PLATES_WHOLE
  detail = unitOf(R, DETAIL_BAND[0], DETAIL_BAND[1])
  outer = outerInks(next.hue)
  inner = innerInks(next.tone)
  hot = hotInk(next.tone)
  const turn = PLATE_TURN * next.spin
  const turns = turn / TAU
  shift = (1 << DISC_LON_BITS) - Math.floor((turns - Math.floor(turns)) * (1 << DISC_LON_BITS))
  placeBands()
  const layout = layoutOf(next.seed)
  const cs = Math.cos(turn)
  const sn = Math.sin(turn)
  const ct = Math.cos(PLATE_TILT)
  const st = Math.sin(PLATE_TILT)
  const cr = Math.cos(PLATE_ROLL)
  const sr = Math.sin(PLATE_ROLL)
  for (let k = 0; k < PLATE_COUNT; k++) {
    if ((!whole && layout.rank[k] > share) || (derelict && layout.lost[k] === 1)) {
      const o = k * MAP_EDGE_STEPS
      outside.fill(HOLE, o, o + MAP_EDGE_STEPS)
      inside.fill(HOLE_LEVEL, ANTIPODE[k] * MAP_EDGE_STEPS, (ANTIPODE[k] + 1) * MAP_EDGE_STEPS)
      if (!derelict && detail > 0 && layout.rank[k] <= share + FRAME_AHEAD) {
        outside.fill(FRAME, o, o + ends.frame)
      }
      continue
    }
    const c = CELLS[k]
    const x = c[0] * cs - c[2] * sn
    const z = c[0] * sn + c[2] * cs
    const y = c[1] * ct + z * st
    const lit = Math.max(0, (x * cr - y * sr) * PLATE_LIGHT[0] + (x * sr + y * cr) * PLATE_LIGHT[1] + (z * ct - c[1] * st) * PLATE_LIGHT[2])
    shadePlate(k, OUTER_BASE + OUTER_LIT * lit + OUTER_SPREAD * layout.toneOut[k], INNER_BASE + INNER_SPREAD * layout.toneIn[k] - (derelict ? INNER_DERELICT : 0), layout.lamp[k] === 1)
  }
}

/* Where a row `v` from the centre passes from the light of the left sun to the right one's: the first pixel nearer the right. With `reach`, the light of each counts to that many of its radii, so a large sun keeps all it lights beside a small one. */
function handoverAt(v: number, mid: number, reach = 0): number {
  const dx = right.x - left.x
  const bias = right.x * right.x + right.y * right.y - left.x * left.x - left.y * left.y - 2 * v * (right.y - left.y) + (left.r * left.r - right.r * right.r) * reach * reach
  if (left === right || dx < 1e-6) {
    return left === right || bias > 0 ? Infinity : -Infinity
  }
  return Math.ceil(bias / (2 * dx) + mid - 0.5)
}

/* For each pixel across the disc, the disc table's column (and row). */
function placeColumns(): void {
  if (columns.length < 2 * R) {
    columns = new Int32Array(2 * R)
  }
  for (let i = 0; i < 2 * R; i++) {
    columns[i] = Math.floor(((i + 0.5) / R) * DISC_HALF)
  }
}

function glow(em: Float32Array, o: number, ink: number, strength: number): void {
  const e = o * 3
  const p = ink * 3
  em[e] += PAL[p] * strength
  em[e + 1] += PAL[p + 1] * strength
  em[e + 2] += PAL[p + 2] * strength
}

/* The inside of the far wall, lit by the star, where no near plate covers it. */
export function drawFarPlates(fb: Framebuffer, cx: number, cy: number): number {
  if (whole && !derelict) {
    return 0
  }
  const mid = R
  const side = 2 * mid
  const ox = Math.round(cx) - mid
  const oy = Math.round(cy) - mid
  const { samples } = PLATE_TABLES.disc
  const { texels } = PLATE_TABLES.map
  const { pixels, width, emissive } = fb
  const soft = 1 / mix(SOFT[0], SOFT[1], detail)
  const steps = inner.length - 1
  const strength = derelict ? INNER_GLOW_DERELICT : INNER_GLOW
  const turn = shift
  const dim = dim16
  const ramp = inner
  const fall = INNER_FALL / mid
  let n = 0
  placeColumns()
  if (nearTexels.length < side * side) {
    nearTexels = new Uint16Array(side * side)
  }
  const kept = nearTexels
  const cols = columns
  nearKept = true
  const bottom = Math.min(side, fb.height - oy)
  for (let j = Math.max(0, -oy); j < bottom; j++) {
    const v = j + 0.5 - mid
    const half = Math.floor(Math.sqrt(mid * mid - v * v) + 0.5)
    const stop = Math.min(mid + half, width - ox)
    const start = Math.max(mid - half, -ox)
    const cut = handoverAt(v, mid)
    const y = oy + j
    const row = cols[j] * SIDE
    const ranks = RANK_ROWS[y & 3]
    for (let part = 0; part < 2; part++) {
      const sun = part === 0 ? left : right
      const from = 0.5 - mid - sun.x
      const v2 = (v - sun.y) ** 2
      const end = part === 0 ? Math.min(stop, cut) : stop
      for (let i = part === 0 ? start : Math.max(start, cut); i < end; i++) {
        const at = row + cols[i]
        const s = samples[at]
        const cover = texels[((s >>> DISC_LON_BITS) << MAP_LON_BITS) | (((s + turn) & LON_MASK) >> DISC_SUB_BITS)]
        kept[j * side + i] = cover
        if (outside[cover] > HOLE) {
          continue
        }
        const f = samples[SIDE * SIDE - 1 - at]
        const seen = texels[((f >>> DISC_LON_BITS) << MAP_LON_BITS) | (((f + turn) & LON_MASK) >> DISC_SUB_BITS)]
        const wall = inside[seen]
        const x = ox + i
        const b = (ranks >> ((x & 3) << 2)) & 15
        if (wall === HOLE_LEVEL || b >= dim) {
          continue
        }
        const u = i + from
        const level = Math.min(0.9999, Math.max(0, wall - fall * Math.sqrt(u * u + v2))) * steps
        const step = level | 0
        const ink = ((level - step - 0.5) * soft + 0.5) * 16 > b + 0.5 ? ramp[step + 1] : ramp[step]
        const o = y * width + x
        pixels[o] = ink
        glow(emissive, o, ink, strength)
        n++
      }
    }
  }
  return n
}

/* The near face: the plates' outsides, the light in the seams, and close up the frames of the plates to come. */
export function drawNearPlates(fb: Framebuffer, cx: number, cy: number): number {
  const mid = R
  const side = 2 * mid
  const ox = Math.round(cx) - mid
  const oy = Math.round(cy) - mid
  const { samples } = PLATE_TABLES.disc
  const { texels } = PLATE_TABLES.map
  const { pixels, width, emissive } = fb
  const lit16 = derelict ? 0 : unitOf(share, SEAM_LIT_FROM, SEAM_LIT_TO) * 16
  const frame16 = detail * 16
  const steps = inner.length - 1
  const turn = shift
  const dim = dim16
  const ramp = inner
  const dark = derelict ? 0 : outer[1]
  const reuse = nearKept
  const kept = nearTexels
  let n = 0
  placeColumns()
  const cols = columns
  const bottom = Math.min(side, fb.height - oy)
  for (let j = Math.max(0, -oy); j < bottom; j++) {
    const v = j + 0.5 - mid
    const half = Math.floor(Math.sqrt(mid * mid - v * v) + 0.5)
    const stop = Math.min(mid + half, width - ox)
    const start = Math.max(mid - half, -ox)
    const cut = handoverAt(v, mid, HOT_REACH)
    const y = oy + j
    const row = cols[j] * SIDE
    const ranks = RANK_ROWS[y & 3]
    for (let part = 0; part < 2; part++) {
      const sun = part === 0 ? left : right
      const from = 0.5 - mid - sun.x
      const v2 = (v - sun.y) ** 2
      const hot2 = (sun.r * HOT_REACH) ** 2
      const rimHot2 = (sun.r * RIM_HOT_REACH) ** 2
      const end = part === 0 ? Math.min(stop, cut) : stop
      for (let i = part === 0 ? start : Math.max(start, cut); i < end; i++) {
        let texel = 0
        if (reuse) {
          texel = kept[j * side + i]
        } else {
          const s = samples[row + cols[i]]
          texel = texels[((s >>> DISC_LON_BITS) << MAP_LON_BITS) | (((s + turn) & LON_MASK) >> DISC_SUB_BITS)]
        }
        const p = outside[texel]
        if (p === HOLE) {
          continue
        }
        const x = ox + i
        const b = (ranks >> ((x & 3) << 2)) & 15
        if (b >= dim) {
          continue
        }
        const o = y * width + x
        n++
        if (p >= 0) {
          pixels[o] = b < p >> 16 ? (p >> 8) & 255 : p & 255
          continue
        }
        if (p === FRAME) {
          if (b < frame16) {
            pixels[o] = outer[2]
          }
          continue
        }
        const u = i + from
        const d2 = u * u + v2
        if (p === RIM) {
          pixels[o] = d2 < rimHot2 ? ramp[3] : ramp[1]
          continue
        }
        if (d2 < hot2) {
          pixels[o] = hot
          glow(emissive, o, hot, HOT_GLOW)
          continue
        }
        if (b >= lit16) {
          pixels[o] = dark
          continue
        }
        const out = Math.sqrt(d2) / mid
        const level = Math.max(0, SEAM_BASE - SEAM_FALL * out) * steps
        const step = level | 0
        const ink = (level - step) * 16 > b + 0.5 ? ramp[step + 1] : ramp[step]
        pixels[o] = ink
        glow(emissive, o, ink, SEAM_GLOW * (SEAM_GLOW_EDGE - out))
      }
    }
  }
  return derelict ? n + drawDebris(fb, cx, cy, R, look, dim16) : n
}

/* A whole swarm: the far wall, the star (drawn by `sun`), the near plates. Returns the pixels written. */
export function drawPlates(fb: Framebuffer, cx: number, cy: number, radius: number, corePx: number, next: PlateLook, dim: number, sun: () => void, pair: PlateSuns | null = null): number {
  aimPlates(next, radius, corePx, dim, pair)
  const far = drawFarPlates(fb, cx, cy)
  sun()
  return far + drawNearPlates(fb, cx, cy)
}
