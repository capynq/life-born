import { hash32 } from '../sim/rng'
import { VIEW_H, VIEW_W } from './closer/types'
import { CITY_SMOKE, ENEMY_BAND, ENEMY_MIX, QUARTER_DARK, SMOKE_MAX, SMOKE_MIN, SMOKE_PER, SMOKE_PERIOD_S, SMOKE_ALPHA, SMOKE_PUFFS, SMOKE_RISE } from './cityWar.constants'

/* A city on a live war's front in the surface view (LB-133), laid on the resolved picture: the quarter toward the enemy darkened by the region's real devastation, smoke columns rising there (more with more devastation; still when the clock is paused, as the time is the view's running time), and the enemy's colour on the edge of the view that faces the land it holds (east to the right, north up, as the patch is laid). */
export type CitySide = 'left' | 'right' | 'top' | 'bottom'

export interface CityWar {
  seed: number
  devast: number
  /* Null when the city touches no land the enemy holds (it was taken across the sea): then no side is coloured. */
  side: CitySide | null
  /* The enemy's colour, 0 to 255 each. */
  enemy: readonly [number, number, number]
  /* 1 while the war is fought, falling to 0 as its mark fades on the globe. */
  alpha: number
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const
const dither = (x: number, y: number): number => (BAYER[((y & 3) << 2) | (x & 3)] + 0.5) / 16

/* How far a pixel is toward the enemy's edge, 0 at the edge to 1 at the far one. */
function depthIn(side: CitySide, x: number, y: number): number {
  return side === 'left' ? x / VIEW_W : side === 'right' ? 1 - x / VIEW_W : side === 'top' ? y / VIEW_H : 1 - y / VIEW_H
}

function mix(out: Uint8Array | Uint8ClampedArray, i: number, rgb: readonly number[], a: number): void {
  out[i] = out[i] + (rgb[0] - out[i]) * a
  out[i + 1] = out[i + 1] + (rgb[1] - out[i + 1]) * a
  out[i + 2] = out[i + 2] + (rgb[2] - out[i + 2]) * a
}

function puff(out: Uint8Array | Uint8ClampedArray, x: number, y: number, r: number, rgb: readonly number[], a: number): void {
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const px = x + dx
      const py = y + dy
      if (px < 0 || py < 0 || px >= VIEW_W || py >= VIEW_H || dx * dx + dy * dy > r * r + r) {
        continue
      }
      const edge = r > 0 && dx * dx + dy * dy > (r - 1) * (r - 1) + r - 1
      if (edge && dither(px, py) >= 0.5) {
        continue
      }
      mix(out, (py * VIEW_W + px) * 4, rgb, a)
    }
  }
}

export function smokeColumns(devast: number): number {
  return Math.min(SMOKE_MAX, SMOKE_MIN + Math.floor(devast / SMOKE_PER))
}

/* `cx`, `cy`: the city's middle in the picture; `time`: the view's running seconds. */
export function drawCityWar(out: Uint8Array | Uint8ClampedArray, war: CityWar, cx: number, cy: number, time: number): void {
  const fade = Math.max(0, Math.min(1, war.alpha))
  const dark = Math.min(1, war.devast) * QUARTER_DARK * fade
  const side = war.side
  for (let y = 0; side !== null && y < VIEW_H; y++) {
    for (let x = 0; x < VIEW_W; x++) {
      const d = depthIn(side, x, y)
      const i = (y * VIEW_W + x) * 4
      if (dark > 0 && d < 0.35 && dither(x, y) < dark * (1 - d / 0.35) * 2) {
        mix(out, i, CITY_SMOKE.dark, 0.5)
      }
      const band = side === 'left' || side === 'right' ? d * VIEW_W : d * VIEW_H
      if (band < ENEMY_BAND) {
        const a = ENEMY_MIX * fade * (1 - band / ENEMY_BAND)
        mix(out, i, war.enemy, dither(x + 1, y + 2) < 0.5 ? a : a * 0.6)
      }
    }
  }
  const n = smokeColumns(war.devast)
  const toward = side === null ? [0, 0] : side === 'left' ? [-1, 0] : side === 'right' ? [1, 0] : side === 'top' ? [0, -1] : [0, 1]
  for (let k = 0; k < n; k++) {
    const u = hash32(war.seed, k * 2 + 1) / 4294967296
    const v = hash32(war.seed, k * 2 + 2) / 4294967296
    const bx = Math.round(cx + toward[0] * (4 + u * 26) + (toward[0] === 0 ? (u - 0.5) * 50 : (v - 0.5) * 16))
    const by = Math.round(cy + toward[1] * (3 + v * 12) + (toward[1] === 0 ? (v - 0.5) * 22 : 0))
    for (let p = 0; p < SMOKE_PUFFS; p++) {
      const phase = (time / SMOKE_PERIOD_S + p / SMOKE_PUFFS + u) % 1
      const px = Math.round(bx + phase * 8 + Math.sin(phase * 5 + v * 6) * 1.5)
      const py = Math.round(by - phase * SMOKE_RISE)
      puff(out, px, py, phase < 0.15 ? 1 : phase < 0.45 ? 2 : phase < 0.75 ? 3 : 4, phase < 0.4 ? CITY_SMOKE.dark : CITY_SMOKE.light, SMOKE_ALPHA * fade * (1 - phase * 0.7))
    }
    const flicker = Math.floor(time * 6 + u * 10) % 2 === 0
    if (fade < 0.5) {
      continue
    }
    puff(out, bx, by, 0, flicker ? CITY_SMOKE.fire : CITY_SMOKE.ember, 1)
    puff(out, bx + 1, by, 0, flicker ? CITY_SMOKE.ember : CITY_SMOKE.fire, 1)
  }
}
