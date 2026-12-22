import { hash32 } from '../sim/rng'
import { CORE_FRAME, type CloserFrame } from './closer/frame'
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

/* The part of the picture on screen, in city pixels from the core's corner (x1 and y1 past the last): the enemy's colour lies on an edge the player sees. */
export interface CityWindow {
  x0: number
  y0: number
  x1: number
  y1: number
}

const wholeOf = (f: CloserFrame): CityWindow => ({ x0: -f.ox, y0: -f.oy, x1: f.w - f.ox, y1: f.h - f.oy })

/* How many pixels in from the enemy's edge of the window a pixel is. */
function pixelsIn(side: CitySide, x: number, y: number, on: CityWindow): number {
  return side === 'left' ? x - on.x0 : side === 'right' ? on.x1 - x : side === 'top' ? y - on.y0 : on.y1 - y
}

function mix(out: Uint8Array | Uint8ClampedArray, i: number, rgb: readonly number[], a: number): void {
  out[i] = out[i] + (rgb[0] - out[i]) * a
  out[i + 1] = out[i + 1] + (rgb[1] - out[i + 1]) * a
  out[i + 2] = out[i + 2] + (rgb[2] - out[i + 2]) * a
}

function puff(out: Uint8Array | Uint8ClampedArray, f: CloserFrame, x: number, y: number, r: number, rgb: readonly number[], a: number): void {
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const px = x + dx
      const py = y + dy
      if (px < -f.ox || py < -f.oy || px >= f.w - f.ox || py >= f.h - f.oy || dx * dx + dy * dy > r * r + r) {
        continue
      }
      const edge = r > 0 && dx * dx + dy * dy > (r - 1) * (r - 1) + r - 1
      if (edge && dither(px, py) >= 0.5) {
        continue
      }
      mix(out, ((py + f.oy) * f.w + px + f.ox) * 4, rgb, a)
    }
  }
}

export function smokeColumns(devast: number): number {
  return Math.min(SMOKE_MAX, SMOKE_MIN + Math.floor(devast / SMOKE_PER))
}

/* `cx`, `cy`: the city's middle in the core; `time`: the view's running seconds; `f`: the picture `out` holds; `on`: the part of it on screen. */
export function drawCityWar(out: Uint8Array | Uint8ClampedArray, war: CityWar, cx: number, cy: number, time: number, f: CloserFrame = CORE_FRAME, on: CityWindow = wholeOf(f)): void {
  const fade = Math.max(0, Math.min(1, war.alpha))
  const dark = Math.min(1, war.devast) * QUARTER_DARK * fade
  const side = war.side
  const span = side === 'left' || side === 'right' ? on.x1 - on.x0 : on.y1 - on.y0
  /* Only the strip along the enemy's edge is marked: the darkened quarter and the coloured band. */
  const deep = Math.max(Math.ceil(span * 0.35), ENEMY_BAND) + 1
  const xFrom = side === 'right' ? Math.max(on.x0, on.x1 - deep) : on.x0
  const xTo = side === 'left' ? Math.min(on.x1, on.x0 + deep) : on.x1
  const yFrom = side === 'bottom' ? Math.max(on.y0, on.y1 - deep) : on.y0
  const yTo = side === 'top' ? Math.min(on.y1, on.y0 + deep) : on.y1
  for (let y = yFrom; side !== null && y < yTo; y++) {
    for (let x = xFrom; x < xTo; x++) {
      const band = pixelsIn(side, x, y, on)
      const d = band / span
      const i = ((y + f.oy) * f.w + x + f.ox) * 4
      if (dark > 0 && d < 0.35 && dither(x, y) < dark * (1 - d / 0.35) * 2) {
        mix(out, i, CITY_SMOKE.dark, 0.5)
      }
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
      puff(out, f, px, py, phase < 0.15 ? 1 : phase < 0.45 ? 2 : phase < 0.75 ? 3 : 4, phase < 0.4 ? CITY_SMOKE.dark : CITY_SMOKE.light, SMOKE_ALPHA * fade * (1 - phase * 0.7))
    }
    const flicker = Math.floor(time * 6 + u * 10) % 2 === 0
    if (fade < 0.5) {
      continue
    }
    puff(out, f, bx, by, 0, flicker ? CITY_SMOKE.fire : CITY_SMOKE.ember, 1)
    puff(out, f, bx + 1, by, 0, flicker ? CITY_SMOKE.ember : CITY_SMOKE.fire, 1)
  }
}
