import { BAYER4, bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { DEPTHS, EDGE_ANGLES, HALO_FALL, LIT_COLUMN, MAP_W, MARK_INKS, RIM_FROM_PX, RIM_PX, SPOT_FROM_DEPTH, TABLE_N, type StarKindLook } from './closeStar.constants'
import { DEPTH_SHIFT } from './ballTable'
import type { StarEdge } from './starEdge'
import type { StarTones } from './starTones'
import { NECK_SLOPE, NECK_STEPS, SEAM_WIDE, SKIN_NEAR_PX, SKIN_STEPS } from './touching.constants'
import { shareB, type TouchProfile } from './touchingProfile'
import type { TouchBody } from './touchingShape'
import type { SkinSheet } from './smallSkin'
import { turnOf } from './turnOf'

/* The runs of pixels a row of a touching pair is made of: one star's own ball, the neck, and the light outside. */

const HALF_TABLE = TABLE_N / 2
const ADDRESS = (1 << DEPTH_SHIFT) - 1
const MAP_BITS = Math.log2(MAP_W)
const SPOT_DEPTH = Math.floor(SPOT_FROM_DEPTH * DEPTHS)

/* What every row of one drawing shares. */
export interface TouchPen {
  fb: Framebuffer
  body: TouchBody
  look: StarKindLook
  tones: StarTones
  edge: StarEdge
  profile: TouchProfile
  table: Int32Array
  skins: readonly [SkinSheet, SkinSheet]
  turn: number
  /* The light of one lit pixel, and the share of the body over what is drawn already. */
  light: number
  share: number
  /* The farthest from the body a pixel of each dither step can be lit, and the squares of that from each middle. */
  litTo: Float64Array
  litA: Float64Array
  litB: Float64Array
  spread: number
}

const line = (y: number): number => Math.min(TABLE_N - 1, Math.max(0, ((y + 1) * HALF_TABLE) | 0)) * TABLE_N
const column = (x: number): number => Math.min(TABLE_N - 1, Math.max(0, ((x + 1) * HALF_TABLE) | 0))

/* The pixels from x0 to x1 of a row that show star `sun`'s own ball. */
export function paintBall(pen: TouchPen, sun: 0 | 1, py: number, x0: number, x1: number): void {
  const { fb, body, table, turn, share, light } = pen
  const { base, gain, pulse, lift, emit, glow } = pen.tones
  const { points, marks, shift } = pen.skins[sun]
  const { ramp, spot } = pen.look
  const { dark } = pen.profile
  const { pixels, emissive } = fb
  const { ux, uz } = body
  const r = sun === 0 ? body.ra : body.rb
  const y = py + 0.5 - (sun === 0 ? body.ay : body.by)
  const last = ramp.length - 1
  const row = line(y / r)
  const step = HALF_TABLE / r
  const lit = LIT_COLUMN[py & 3]
  const dither = (py & 3) * 4
  const [up, across] = [MAP_BITS + shift, MAP_BITS - shift]
  const perDepth = (uz * r) / DEPTHS
  let x = x0 + 0.5 - (sun === 0 ? body.ax : body.bx)
  let c = (x / r + 1) * HALF_TABLE
  const s0 = y * body.uy + (sun === 0 ? 0 : body.d)
  for (let px = x0, o = py * fb.width + x0; px <= x1; px++, o++, c += step, x++) {
    if (share < 1 && bayer(px + 1, py + 2) >= share) {
      continue
    }
    const cell = table[row + (c | 0)]
    const depth = cell >>> DEPTH_SHIFT
    const at = cell & ADDRESS
    const q = ((at >> up) << across) + (((at + turn) & (MAP_W - 1)) >> shift)
    const mark = marks[q]
    if (mark !== 0 && mark <= MARK_INKS && spot !== null && depth > SPOT_DEPTH) {
      pixels[o] = spot[mark - 1]
      continue
    }
    const point = points[q]
    const v = base[depth] - dark[pen.profile.at(s0 + x * ux + depth * perDepth)] + ((point >> 8) + pulse[point & 255] + lift[mark]) * gain[depth] + 1 - BAYER4[dither + (px & 3)]
    const k = v <= 0 ? 0 : v >= last ? last : v | 0
    pixels[o] = ramp[k]
    if (share < 1 || (px & 3) === lit) {
      const e = glow[depth] * light
      const p = o * 3
      const i = k * 3
      emissive[p] += e * emit[i]
      emissive[p + 1] += e * emit[i + 1]
      emissive[p + 2] += e * emit[i + 2]
    }
  }
}

/* The height at which no skin can be any more. */
function outOf({ ax, ay, az, bx, by, bz, ra, rb, neck }: TouchBody, flat: number, x: number, y: number): number {
  const flatB = (x - bx + ax) ** 2 + (y - by + ay) ** 2
  return Math.max(Math.sqrt(Math.max(0, (ra + neck / 4) ** 2 - flat)), bz - az + Math.sqrt(Math.max(0, (rb + neck / 4) ** 2 - flatB)))
}

/* The height of the neck's skin over a pixel (x, y from A's middle), from a height in the body and a first guess. A step that would leave what is known to hold the skin halves that instead. */
export function neckSkin({ body, profile }: Pick<TouchPen, 'body' | 'profile'>, x: number, y: number, inside: number, guess: number): number {
  const { ux, uy, uz, neck } = body
  const flat = x * x + y * y
  const level = x * ux + y * uy
  const slope = NECK_SLOPE * Math.min(body.ra, body.rb)
  let low = inside
  let high = Infinity
  let z = guess
  for (let step = 0; step < SKIN_STEPS; step++) {
    const i = profile.at(level + z * uz)
    const over = flat + z * z - profile.far[i]
    if (over > 0) {
      high = z
    } else {
      low = z
    }
    const to = z - over / Math.max(slope, 2 * z - uz * profile.rise[i])
    if (high === Infinity && to > z + neck / 4) {
      high = Math.max(z, outOf(body, flat, x, y))
    }
    const next = to >= low && to <= high ? to : (low + high) / 2
    const still = Math.abs(next - z) < SKIN_NEAR_PX
    z = next
    if (still) {
      break
    }
  }
  return z
}

/* The neck under one pixel, its skin at a height `z`. */
function paintNeckAt(pen: TouchPen, px: number, py: number, x: number, y: number, z: number): void {
  const { fb, body, table, turn, share, light, profile } = pen
  const { ux, uy, uz, d } = body
  const { base, gain, pulse, lift, emit, glow } = pen.tones
  const { ramp, spot } = pen.look
  const s = x * ux + y * uy + z * uz
  const i = profile.at(s)
  const depth = Math.min(DEPTHS - 1, Math.max(0, ((profile.along[i] * uz + profile.outward[i] * (z - s * uz)) * DEPTHS) | 0))
  const sun = profile.half[i] + (bayer(px + 2, py + 1) - 0.5) * SEAM_WIDE > 0.5 ? 1 : 0
  const near = sun === 0 ? profile.nearA[i] : profile.nearB[i]
  const off = sun * d
  const at = table[line((y - off * uy) * near) + column((x - off * ux) * near)] & ADDRESS
  const { points, marks, shift } = pen.skins[sun]
  const q = ((at >> (MAP_BITS + shift)) << (MAP_BITS - shift)) + (((at + turn) & (MAP_W - 1)) >> shift)
  const o = py * fb.width + px
  const mark = marks[q]
  if (mark !== 0 && mark <= MARK_INKS && spot !== null && depth > SPOT_DEPTH) {
    fb.pixels[o] = spot[mark - 1]
    return
  }
  const last = ramp.length - 1
  const v = base[depth] - profile.dark[i] + ((points[q] >> 8) + pulse[points[q] & 255] + lift[mark]) * gain[depth] + 1 - BAYER4[(py & 3) * 4 + (px & 3)]
  const k = v <= 0 ? 0 : v >= last ? last : v | 0
  fb.pixels[o] = ramp[k]
  if (share < 1 || (px & 3) === LIT_COLUMN[py & 3]) {
    const e = glow[depth] * light
    for (let c = 0; c < 3; c++) {
      fb.emissive[o * 3 + c] += e * emit[k * 3 + c]
    }
  }
}

/* The pixels from x0 to x1 that lie over a ball where the neck begins. */
export function paintNeck(pen: TouchPen, py: number, x0: number, x1: number): void {
  const { ax, ay, az, bx, by, bz, ra, rb } = pen.body
  const y = py + 0.5 - ay
  const [insideA, insideB] = [ra * ra - y * y, rb * rb - (py + 0.5 - by) ** 2]
  /* The skin of the pixel before is the best guess. */
  let skin = 0
  for (let px = x0; px <= x1; px++) {
    if (pen.share < 1 && bayer(px + 1, py + 2) >= pen.share) {
      continue
    }
    const x = px + 0.5 - ax
    const xb = px + 0.5 - bx
    const zA = Math.sqrt(Math.max(0, insideA - x * x))
    const b2 = insideB - xb * xb
    const from = b2 > 0 ? Math.max(insideA > x * x ? zA : -Infinity, bz - az + Math.sqrt(b2)) : zA
    skin = neckSkin(pen, x, y, from, Math.max(from, skin))
    paintNeckAt(pen, px, py, x, y, skin)
  }
}

/* The pixels from x0 to x1 over neither ball: the neck where it stands out past both, and the light round the body. */
export function paintPast(pen: TouchPen, py: number, x0: number, x1: number): void {
  const { fb, body, profile, litTo, litA, litB, edge, share } = pen
  const { rim, halo } = pen.look
  const { ax, ay, az, bx, by, bz, ra, rb, ux, uy, uz, neck } = body
  const { far, rise } = profile
  const y = py + 0.5 - ay
  const yb = py + 0.5 - by
  const lined = Math.max(ra, rb) > RIM_FROM_PX
  for (let px = x0; px <= x1; px++) {
    const x = px + 0.5 - ax
    const xb = px + 0.5 - bx
    const squareA = x * x + y * y
    const squareB = xb * xb + yb * yb
    const step = (py & 3) * 4 + (px & 3)
    if ((squareA >= litA[step] && squareB >= litB[step]) || (share < 1 && bayer(px + 1, py + 2) >= share)) {
      continue
    }
    const gapA = Math.sqrt(squareA) - ra
    let past = gapA
    let h = 0
    /* Most of the light is one star's alone, which needs no second root. */
    if (squareB < (Math.max(0, gapA + neck) + rb) ** 2) {
      const gapB = Math.sqrt(squareB) - rb
      h = shareB(gapA, gapB, neck)
      past = h >= 1 ? gapB : gapA + (gapB - gapA) * h - neck * h * (1 - h)
    }
    if (past >= litTo[step]) {
      continue
    }
    if (h > 0 && h < 1) {
      const level = x * ux + y * uy
      let z = (bz - az) * h
      let i = profile.at(level + z * uz)
      for (let k = 0; k < NECK_STEPS; k++) {
        z = (uz * rise[i]) / 2
        i = profile.at(level + z * uz)
      }
      const over = squareA + z * z - far[i]
      if (over < 0) {
        paintNeckAt(pen, px, py, x, y, neckSkin(pen, x, y, z, z + Math.sqrt(-over)))
        continue
      }
      const s = level + z * uz
      const skin = Math.max(0, far[i] - s * s)
      past = Math.min(gapA, Math.sqrt(squareB) - rb, Math.max(past, Math.sqrt(over + skin) - Math.sqrt(skin)))
    }
    const o = py * fb.width + px
    if (past < RIM_PX && lined) {
      fb.pixels[o] = rim
      continue
    }
    const t = turnOf(x - (bx - ax) * h, y - (by - ay) * h) * EDGE_ANGLES
    const i = t | 0
    const q = 1 - past / ((edge.rays[i] + (edge.rays[i + 1] - edge.rays[i]) * (t - i)) * pen.spread * (ra + (rb - ra) * h))
    if (q <= 0) {
      continue
    }
    const v = q * q * HALO_FALL.steep
    const b = bayer(px, py)
    if (v > b * HALO_FALL.thin) {
      const at = Math.max(0, v - 0.35)
      fb.pixels[o] = halo[v < 1 ? 0 : Math.min(halo.length - 1, Math.floor(at) + (at % 1 > b ? 1 : 0))]
    }
  }
}
