import { hex, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import type { Dyes } from '../look/yard/inks'
import { CRAFTS, type CraftKind } from './crafts.constants'

const FIRE: RGB = [160, 206, 255]
const HOT: RGB = [240, 250, 255]
const NAV: RGB = [255, 214, 150]

/* Where a small craft is, how large, and how hard it burns, back and down. */
export interface Flown { x: number; y: number; k: number; a: number; left: boolean; burns: number; lifts: number }

const inksOf = ({ fill, mid }: Dyes): Readonly<Record<string, RGB>> => ({
  w: hex('#d6dbe6'), n: hex('#98a1b8'), s: hex('#5d6680'), d: fill, m: mid, g: [255, 226, 158], f: hex('#454c64'), c: hex('#b08a4c'), o: hex('#76809c'), e: hex('#2c3248'),
})

/* The small craft that come and go, at any size: from afar each is a light with a tail. */
export class Crafts {
  private readonly inks: Readonly<Record<string, RGB>>

  constructor(dyes: Dyes) {
    this.inks = inksOf(dyes)
  }

  /* i, j: its middle in the picture; `z` how large a cell of it is there. */
  paint(s: Screen, kind: CraftKind, i: number, j: number, z: number, { a, left, burns, lifts }: Flown, t: number): void {
    const rows = CRAFTS[kind]
    const [w, h] = [rows[0].length, rows.length]
    const [W, H] = [w * z, h * z]
    if (a <= 0.02 || i < -W - 30 || j < -H - 30 || i > s.w + W + 30 || j > s.h + H + 30) {
      return
    }
    const back = left ? 1 : -1
    if (burns > 0.02) {
      const flick = 0.85 + 0.15 * Math.sin(t * 9)
      const long = (3 + 15 * z) * burns * flick
      s.beam(i + back * W * 0.5, j, i + back * (W * 0.5 + long), j, FIRE, 0.7 * a * burns)
      s.glow(i + back * (W * 0.5 + 1), j, 2 + 11 * z * burns, FIRE, 0.75 * a * burns, 5)
      s.ink(i + back * (W * 0.5 + 0.5), j, HOT, a * burns)
    }
    if (z < 0.16) {
      s.ink(i, j, NAV, a)
      s.ink(i + back, j, this.inks.n, a * 0.7)
      return
    }
    const [x0, y0] = [Math.round(i - W / 2), Math.round(j - H / 2)]
    for (let v = 0; v < H; v++) {
      const row = rows[Math.min(h - 1, Math.floor((v + 0.5) / z))]
      for (let u = 0; u < W; u++) {
        const k = Math.min(w - 1, Math.floor((u + 0.5) / z))
        const q = row[left ? k : w - 1 - k]
        if (q !== '.') {
          s.ink(x0 + u, y0 + v, this.inks[q], a)
        }
      }
    }
    if (lifts > 0.02 && z > 0.4) {
      for (const side of [-0.3, 0.3]) {
        s.glow(i + side * W, y0 + H, (3 + 5 * lifts) * z, FIRE, 0.6 * a * lifts, 4)
      }
    }
    const beat = 0.5 + 0.5 * Math.sin(t * 2.6)
    s.glow(i, y0 - z, 1.5 + 5 * z, NAV, 0.7 * a * beat, 4)
  }
}
