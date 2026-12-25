import { bayer } from '../dither'
import { C } from '../palette'
import { CLIP_STEP_PX, COLD, DUSTY, FAR, FAR_FROM, FEET, HOT, OWN_FAR_GLOW, READS_PER_PX, STEPS, WARM } from './disc.constants'
import { over } from './discStage'
import { meanOf, type DiscTable } from './discTable'

/* A disc as it lies on the screen, in px from the one it goes round: its edges, how flat it is seen, how far it leans. Its near half is the upper one, as a ring's is (smallRing.ts). */
export interface DiscShape {
  /* The radius of the one it goes round. */
  r: number
  inner: number
  outer: number
  flat: number
  lean: number
}

export interface DiscDress {
  table: DiscTable
  power: number
  dusty: number
  /* Lit by the one it goes round alone, with no star. */
  own: boolean
  great: number
}

/* A disc painted once, in px round its own middle, with its star's full light on it. The shadow of its giant (discShadow.ts) and a star behind it are worked out again where they fall, from the dust and the inks kept here, so it is painted anew only when it looks different. */
export interface DiscPicture {
  x0: number
  y0: number
  w: number
  h: number
  /* The columns each row begins and ends at. */
  from: Int16Array
  to: Int16Array
  ink: Uint8Array
  /* How much a pixel lets no light through, 0 to 255, and which of INKS it wears. */
  dust: Uint8Array
  tint: Uint8Array
  /* The inks once more with the giant's shadow on them (discShadow.ts), and the light and power they were laid for: NaN while they are not. */
  lit: Uint8Array
  readonly shade: { x: number; y: number; power: number }
}

export const NOTHING = 255
export const TINT_COLD = 2
export const INKS: readonly (readonly number[])[] = [WARM, DUSTY, COLD]

/* The view as a box round the disc's middle, in px. */
export interface DiscClip {
  left: number
  top: number
  right: number
  bottom: number
}

let dust = new Float32Array(0)
let ice = new Float32Array(0)

/* The table read for a disc of this size, by how far out a pixel lies and how much of the disc it covers there. */
function readTable({ inner, outer, flat }: DiscShape, table: DiscTable): number {
  const reads = Math.ceil((outer - inner) * READS_PER_PX) + 2
  if (dust.length < reads * FEET) {
    dust = new Float32Array(reads * FEET)
    ice = new Float32Array(reads * FEET)
  }
  const span = STEPS / (outer - inner)
  for (let k = 0; k < FEET; k++) {
    const foot = 0.5 * (1 + ((1 / flat - 1) * k) / (FEET - 1))
    for (let i = 0; i < reads; i++) {
      const at = i / READS_PER_PX
      dust[k * reads + i] = meanOf(table.dust, (at - foot) * span, (at + foot) * span)
      ice[k * reads + i] = meanOf(table.ice, (at - foot) * span, (at + foot) * span)
    }
  }
  return reads
}

/* The half-axes of the box a disc lies in. */
export function discBox({ outer, flat, lean }: Omit<DiscShape, 'r' | 'inner'>): { wide: number; high: number } {
  const c = Math.cos(lean)
  const s = Math.sin(lean)
  return { wide: Math.ceil(Math.hypot(outer * c, outer * flat * s)), high: Math.ceil(Math.hypot(outer * s, outer * flat * c)) }
}

export function newPicture(): DiscPicture {
  return { x0: 0, y0: 0, w: 0, h: 0, from: new Int16Array(0), to: new Int16Array(0), ink: new Uint8Array(0), dust: new Uint8Array(0), tint: new Uint8Array(0), lit: new Uint8Array(0), shade: { x: Number.NaN, y: Number.NaN, power: Number.NaN } }
}

/* The clip in whole steps, so a disc that drifts across the edge of the view is not painted anew for every pixel. */
export const clipDown = (v: number): number => Math.floor(v / CLIP_STEP_PX) * CLIP_STEP_PX
export const clipUp = (v: number): number => Math.ceil(v / CLIP_STEP_PX) * CLIP_STEP_PX

const ownStep = (d: number, f: number, power: number, near: boolean, least: number): number => (Math.pow(1 - f, 1.25) * 1.15 + least) * d * power * 6.6 * (near ? 0.86 : 1)

export function paintPicture(out: DiscPicture, shape: DiscShape, dress: DiscDress, clip: DiscClip): DiscPicture {
  const { inner, outer, flat, lean } = shape
  const { power, dusty, own } = dress
  const farGlow = OWN_FAR_GLOW[0] + (OWN_FAR_GLOW[1] - OWN_FAR_GLOW[0]) * dress.great
  const { wide, high } = discBox(shape)
  out.x0 = Math.max(-wide, clip.left)
  out.y0 = Math.max(-high, clip.top)
  out.w = Math.max(0, Math.min(wide, clip.right) - out.x0)
  out.h = Math.max(0, Math.min(high, clip.bottom) - out.y0)
  out.shade.x = Number.NaN
  const size = out.w * out.h
  if (out.ink.length < size) {
    out.ink = new Uint8Array(size)
    out.dust = new Uint8Array(size)
    out.tint = new Uint8Array(size)
    out.lit = new Uint8Array(size)
  }
  if (out.from.length < out.h) {
    out.from = new Int16Array(out.h)
    out.to = new Int16Array(out.h)
  }
  const reads = readTable(shape, dress.table)
  const c = Math.cos(lean)
  const s = Math.sin(lean)
  const steep = 1 / (flat * flat)
  const feet = (FEET - 1) / (steep - 1)
  const a = c * c + s * s * steep
  const least = inner * inner
  for (let j = 0; j < out.h; j++) {
    const dy = out.y0 + j + 0.5
    /* Where the row meets the disc's rim. */
    const mid = (-dy * s * c * (1 - steep)) / a
    const half2 = mid * mid - (dy * dy * (s * s + c * c * steep) - outer * outer) / a
    const half = half2 > 0 ? Math.sqrt(half2) : 0
    const from = Math.min(out.w, Math.max(0, Math.ceil(mid - half - 0.5) - out.x0))
    const to = half2 > 0 ? Math.min(out.w, Math.max(from, Math.floor(mid + half - 0.5) - out.x0 + 1)) : from
    out.from[j] = from
    out.to[j] = to
    const y = out.y0 + j
    for (let i = from; i < to; i++) {
      const at = j * out.w + i
      const x = out.x0 + i
      const dx = x + 0.5
      const u = dx * c + dy * s
      const b = (dy * c - dx * s) / flat
      const u2 = u * u
      const b2 = b * b
      const far2 = u2 + b2
      if (far2 < least) {
        out.ink[at] = NOTHING
        out.dust[at] = 0
        continue
      }
      /* How steeply the pixel lies on the disc: wide across its near and far ends, narrow at its sides. */
      const foot = (((u2 + b2 * steep) / far2 - 1) * feet + 0.5) | 0
      const far = Math.sqrt(far2)
      const read = foot * reads + (((far - inner) * READS_PER_PX + 0.5) | 0)
      const d = dust[read]
      out.dust[at] = d * 255
      if (d <= 0) {
        out.ink[at] = NOTHING
        continue
      }
      const k = bayer(x, y)
      if (own) {
        const f = (far - inner) / (outer - inner)
        const step = Math.floor(ownStep(d, f, power, b < 0, farGlow) + 1 - k) - 1
        out.ink[at] = step >= 0 ? (over(FAR_FROM, f) <= bayer(x + 1, y + 2) ? HOT : FAR)[Math.min(5, step)] : d > k ? C.void : NOTHING
        continue
      }
      const tint = ice[read] > bayer(x + 2, y + 1) ? TINT_COLD : dusty > bayer(x + 3, y + 1) ? 1 : 0
      out.tint[at] = tint
      out.ink[at] = inkOf(tint, d, d * power, k)
    }
  }
  return out
}

/* The ink of dust `d` thick under `light` of its star; where it is too dark for one it still hides what is behind it. */
export function inkOf(tint: number, d: number, light: number, k: number): number {
  const step = Math.floor(light * 7 + 1 - k) - 1
  return step >= 0 ? INKS[tint][Math.min(6, step)] : d > k ? C.void : NOTHING
}
