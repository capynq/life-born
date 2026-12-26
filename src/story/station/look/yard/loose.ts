import { bayer, packed, TAU, type RGB } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { PLATE as SIZE } from '../../yard/yard.constants'
import { FRAME } from '../look.constants'
import { Plate, type Frame } from '../plate'
import { shadeOf } from '../shapes'
import { WHITE } from './inks'

const HALF = 36
const TURNS = 48
export const LOOSE_BOX: Frame = { left: -HALF, top: -HALF, w: HALF * 2, h: HALF * 2 }

/* A new plate of a ship's skin, bent as her back is: its colour and lean at a place of its own, or null beside it. */
function skinAt(x: number, y: number): { c: RGB; nx: number; ny: number } | null {
  const v = (y - (x * x) / 260 + 1) / SIZE.high
  if (Math.abs(x) > SIZE.wide || Math.abs(v) > 1) {
    return null
  }
  const rim = Math.abs(x) > SIZE.wide - 2 || Math.abs(v) > 0.92
  const bolt = Math.abs(Math.abs(x) - SIZE.wide + 5) < 1 && Math.abs(y + 40) % 9 < 1
  return { c: rim ? FRAME[3] : bolt ? FRAME[2] : shadeOf(WHITE, 7 + Math.floor((y + 40) / 15), 5), nx: x / 60, ny: v * 0.7 }
}

/* The slip is all lamps: a plate in the air is lit from above, warm, and from below by what the hull throws back. */
function floodlit(c: RGB, nx: number, ny: number, x: number, y: number): number {
  const by = Math.floor(5 * (0.66 - ny * 0.5 + nx * 0.1) + bayer(x & 3, y & 3)) / 5
  const [r, g, b] = [c[0] * (0.09 + by * 0.86), c[1] * (0.11 + by * 0.79), c[2] * (0.17 + by * 0.7)].map((v) => Math.min(255, Math.round(v)))
  return packed(r, g, b)
}

/* A loose plate as it lies turned, each turn made once. */
export class LoosePlates {
  private readonly made = new Map<number, Plate>()

  at(turn: number): Plate {
    const k = ((Math.round((turn / TAU) * TURNS) % TURNS) + TURNS) % TURNS
    const p = this.made.get(k) ?? this.make((k / TURNS) * TAU)
    this.made.set(k, p)
    return p
  }

  private make(turn: number): Plate {
    const p = new Plate(LOOSE_BOX)
    const [c, n] = [Math.cos(turn), Math.sin(turn)]
    for (let y = -HALF; y < HALF; y++) {
      for (let x = -HALF; x < HALF; x++) {
        const k = skinAt(x * c + y * n, -x * n + y * c)
        if (k !== null) {
          p.lit[(y + HALF) * HALF * 2 + x + HALF] = floodlit(k.c, k.nx * c - k.ny * n, k.nx * n + k.ny * c, x, y)
        }
      }
    }
    return p
  }
}

/* Painted cells laid down `g` times as large, their middle at X, Y. */
export function layAt(s: Screen, { lit, box: { left, top, w, h } }: Plate, X: number, Y: number, g: number): void {
  const [x0, y0] = [Math.floor(X + left * g), Math.floor(Y + top * g)]
  for (let j = Math.max(0, y0); j < Math.min(s.h, y0 + h * g); j++) {
    const row = Math.min(h - 1, Math.floor((j - y0 + 0.5) / g)) * w
    for (let i = Math.max(0, x0); i < Math.min(s.w, x0 + w * g); i++) {
      const c = lit[row + Math.min(w - 1, Math.floor((i - x0 + 0.5) / g))]
      if (c !== 0) {
        s.px32[j * s.w + i] = c
      }
    }
  }
}
