import { BAYER4, bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { cellsOf, cellTone, edgeAt, gasInk, plumeAt, toneAt } from './giantCells'
import { BOIL_STEPS, COOL_INKS, GAS_PX, GIANT_ANGLES, GIANT_GRID, LUMPS, PLUMES, SPRITE_MAX_PX } from './star.constants'
import { turnOf } from './turnOf'

/* A giant too large for a sprite, seen on the way into it until its surface is made: its cells are worked out once on a small grid and read between its points, its edge once by the angle, so its size on screen costs no more than its pixels. */

const TAU = 2 * Math.PI
const SPAN = 2 * LUMPS.most
const heats = new Float32Array(GIANT_GRID * GIANT_GRID)
const shades = new Float32Array(GIANT_GRID * GIANT_GRID)
const edges = new Float32Array(GIANT_ANGLES)
const plumes = new Uint8Array(GIANT_ANGLES)
let made = -1

function prepare(seed: number, step: number): void {
  const key = seed * BOIL_STEPS + step
  if (key === made) {
    return
  }
  made = key
  const cells = cellsOf(seed, step)
  const out = { heat: 0, shade: 0 }
  for (let k = 0; k < heats.length; k++) {
    cellTone(cells, ((k % GIANT_GRID) / (GIANT_GRID - 1) - 0.5) * SPAN, (Math.floor(k / GIANT_GRID) / (GIANT_GRID - 1) - 0.5) * SPAN, out)
    heats[k] = out.heat
    shades[k] = out.shade
  }
  for (let k = 0; k < GIANT_ANGLES; k++) {
    const a = (k / GIANT_ANGLES) * TAU
    edges[k] = edgeAt(a, seed, (step / BOIL_STEPS) * TAU)
    plumes[k] = plumeAt(a, seed) ? 1 : 0
  }
}

function between(table: Float32Array, at: number, u: number, v: number): number {
  const top = table[at] + (table[at + 1] - table[at]) * u
  const low = table[at + GIANT_GRID] + (table[at + GIANT_GRID + 1] - table[at + GIANT_GRID]) * u
  return top + (low - top) * v
}

export function paintGiant(fb: Framebuffer, cx: number, cy: number, r: number, seed: number, step: number, dim: number): void {
  prepare(seed, step)
  const gas = GAS_PX / SPRITE_MAX_PX
  const far = LUMPS.most + gas
  const n = Math.ceil(r * far)
  const { pixels, width, height } = fb
  const scale = (GIANT_GRID - 1) / SPAN / r
  const middle = (GIANT_GRID - 1) / 2
  for (let y = Math.max(-n, -cy); y <= Math.min(n, height - 1 - cy); y++) {
    const half = Math.floor(Math.sqrt(Math.max(0, far * far * r * r - y * y)))
    const dither = (y & 3) * 4
    const gy = y * scale + middle
    /* Well inside the edge two pixels share a tone, each with its own dither. */
    const inside = Math.sqrt(Math.max(0, LUMPS.sure * LUMPS.sure * r * r - y * y)) - 1
    let v = -1
    const row = Math.min(GIANT_GRID - 2, Math.max(0, Math.floor(gy)))
    for (let x = Math.max(-half, -cx); x <= Math.min(half, width - 1 - cx); x++) {
      if (dim < 1 && dim <= bayer(cx + x, cy + y)) {
        continue
      }
      const o = (cy + y) * width + cx + x
      if ((x & 1) === 1 && v >= 0 && x < inside && -x < inside) {
        const i = v | 0
        pixels[o] = v - i > BAYER4[dither + (x & 3)] ? COOL_INKS[i + 1] : COOL_INKS[i]
        continue
      }
      const d = Math.sqrt(x * x + y * y) / r
      let edge = 1
      if (d >= LUMPS.sure) {
        const a = (turnOf(x / r, y / r) * GIANT_ANGLES) & (GIANT_ANGLES - 1)
        edge = edges[a]
        if (d > edge) {
          const out = (d - edge) / gas
          if (plumes[a] === 1 && (1 - out) * PLUMES.cover > BAYER4[dither + (x & 3)]) {
            pixels[o] = gasInk(out)
          }
          continue
        }
      }
      const gx = x * scale + middle
      const column = gx | 0
      const at = row * GIANT_GRID + column
      v = toneAt(between(heats, at, gx - column, gy - row), between(shades, at, gx - column, gy - row), Math.sqrt(Math.max(0, 1 - (d / edge) ** 2)))
      const i = v | 0
      pixels[o] = v - i > BAYER4[dither + (x & 3)] ? COOL_INKS[i + 1] : COOL_INKS[i]
    }
  }
}
