/* The civ inks (LB-9 C4): CIV_HUES dim, desaturated hues over the cool and magenta range (HUE_FROM_DEG to HUE_TO_DEG, away from the stars' red-to-yellow and near-white), so a tint never reads as a star or a glow; three inks each (tint, a second shade for a civil war's faction, a line for rings, borders and ships). They sit after the art palette (from INK_BASE), so the colour searches over PALETTE_SIZE never pick them. */
export const INK_BASE = 49
export const CIV_HUES = 16
const INKS_PER_HUE = 3
const HUE_FROM_DEG = 150
const HUE_TO_DEG = 340

const TINT = { s: 0.3, l: 0.34 }
const SHADE = { s: 0.26, l: 0.44 }
const LINE = { s: 0.32, l: 0.58 }

function channel(p: number, q: number, t: number): number {
  const u = t < 0 ? t + 1 : t > 1 ? t - 1 : t
  if (u < 1 / 6) {
    return p + (q - p) * 6 * u
  }
  if (u < 1 / 2) {
    return q
  }
  if (u < 2 / 3) {
    return p + (q - p) * (2 / 3 - u) * 6
  }
  return p
}

function hex(h: number, s: number, l: number): string {
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const byte = (v: number): string => Math.round(v * 255).toString(16).padStart(2, '0')
  return `#${byte(channel(p, q, h + 1 / 3))}${byte(channel(p, q, h))}${byte(channel(p, q, h - 1 / 3))}`
}

function inks(): string[] {
  const out: string[] = []
  for (let k = 0; k < CIV_HUES; k++) {
    const h = (HUE_FROM_DEG + ((HUE_TO_DEG - HUE_FROM_DEG) * k) / (CIV_HUES - 1)) / 360
    out.push(hex(h, TINT.s, TINT.l), hex(h, SHADE.s, SHADE.l), hex(h, LINE.s, LINE.l))
  }
  return out
}

export const CIV_INK_HEX: readonly string[] = inks()
export const INK_COUNT = CIV_INK_HEX.length

export function tintInk(hue: number): number {
  return INK_BASE + hue * INKS_PER_HUE
}

export function shadeInk(hue: number): number {
  return INK_BASE + hue * INKS_PER_HUE + 1
}

export function lineInk(hue: number): number {
  return INK_BASE + hue * INKS_PER_HUE + 2
}

/* The order free hues are handed out in: bit-reversed, so the first few civs on screen sit far apart on the wheel. */
export const HUE_ORDER: readonly number[] = [0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15]
