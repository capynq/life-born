import { bayer, ditherPick } from './dither'
import type { Framebuffer } from './framebuffer'
import { groundPut } from './groundPut'
import { DUST_BEND, DUST_FULL_ACT, DUST_INKS, DUST_KNEES, DUST_SHARE, DUST_SPREAD, DUST_WIDTH_LEAST, GAS_INKS, GAS_KNEES, GAS_SWAYS, GAS_WIDTH_PX, INK_BLEND } from './comet.constants'

/* A comet's two tails (LB-134): `length` px of gas away from the star along the unit vector (tx, ty), and a dust tail of DUST_SHARE of that. `act` is how awake the comet is (cometActivity), `side` which way the dust bends (1 or -1), `root` the dust's half width at the head and `gas` the gas tail's half width, 0 for the least. */
export interface Tails {
  tx: number
  ty: number
  length: number
  act: number
  side: number
  root: number
  gas: number
}

/* The ink at `q` of a tail's length: whole zones, the change from one to the next dithered. */
function inkAt(inks: readonly number[], knees: readonly number[], q: number, x: number, y: number): number {
  for (let k = 0; k < knees.length; k++) {
    if (q < knees[k]) {
      const near = (q - knees[k] + INK_BLEND) / INK_BLEND
      return near <= 0 ? inks[k] : ditherPick(inks[k], inks[k + 1], near, x, y)
    }
  }
  return inks[knees.length]
}

/* A straight blue gas tail and a broad dust tail that bends away from it, each thinning out by the Bayer grid along its length; over the sky, orbits and belts' ground only, so a world keeps its pixels. The same picture at any size: the system view's head and the close-up's body both draw this one. */
export function drawCometTails(fb: Framebuffer, cx: number, cy: number, t: Tails): void {
  const { tx, ty, length } = t
  if (length < 1) {
    return
  }
  const dust = length * DUST_SHARE
  const awake = Math.min(1, t.act / DUST_FULL_ACT) * (0.35 + 0.65 * t.act)
  const spread = DUST_SPREAD * (0.35 + t.act)
  const wide = t.root + dust * (spread + DUST_BEND) + 2
  const ends = [0, length].flatMap((s) => [-wide, wide].map((w) => ({ x: cx + tx * s - ty * w, y: cy + ty * s + tx * w })))
  const x0 = Math.max(0, Math.floor(Math.min(...ends.map((e) => e.x))))
  const x1 = Math.min(fb.width - 1, Math.ceil(Math.max(...ends.map((e) => e.x))))
  const y0 = Math.max(0, Math.floor(Math.min(...ends.map((e) => e.y))))
  const y1 = Math.min(fb.height - 1, Math.ceil(Math.max(...ends.map((e) => e.y))))
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const px = x - cx
      const py = y - cy
      const s = px * tx + py * ty
      if (s < 0.5 || s > length) {
        continue
      }
      const across = py * tx - px * ty
      const b = bayer(x, y)
      const q = s / length
      const gas = Math.max(GAS_WIDTH_PX, t.gas) * (1 - 0.4 * q)
      if (Math.abs(across - Math.sin(q * GAS_SWAYS) * q * gas) < gas && 1.15 - q > b) {
        groundPut(fb, x, y, inkAt(GAS_INKS, GAS_KNEES, q, x, y), 1)
        continue
      }
      const d = s / dust
      if (d > 1 || awake <= 0) {
        continue
      }
      const half = Math.max(DUST_WIDTH_LEAST, t.root) + s * spread
      const off = Math.abs(across - t.side * d * d * dust * DUST_BEND) / half
      if (off < 1 && (1 - d) * (1 - 0.6 * off) * awake > b) {
        groundPut(fb, x, y, inkAt(DUST_INKS, DUST_KNEES, d, x, y), 1)
      }
    }
  }
}
