import { packed, type RGB } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { BODY, LEGS, OUTLINE } from '../../../land/pilot/pilot.constants'
import type { Person } from '../../yard/folk'
import { FLOAT } from '../figures.constants'
import { FRAME } from '../look.constants'
import type { Dyes } from './inks'

type Cells = readonly (readonly [number, number, number])[]
const CORD: RGB = [150, 156, 180]
const ARC: RGB = [120, 190, 255]
const ARC_MID: RGB = [214, 240, 255]
const WHITE: RGB = [255, 255, 255]
const EMBER: RGB = [255, 214, 150]
const EMBERS = [[3, 5], [-2, 7], [5, 9], [1, 12]] as const
const SHEET: RGB = [214, 219, 228]
const GLASS: RGB = [255, 236, 190]
const FRAMES: readonly (readonly string[])[] = [...LEGS.side.map((legs) => [...BODY.side, ...legs]), FLOAT.leap]

/* The folk of the yard in suits of their colour, each picture of them made once. */
export class People {
  private readonly made = new Map<number, Cells>()
  private readonly inks: Readonly<Record<string, number>>

  constructor(private readonly dyes: Dyes) {
    const { fill, mid, deep, pale } = dyes
    const inks: Record<string, RGB> = { w: fill, s: mid, r: pale, p: mid, P: deep, b: [54, 50, 66], g: [250, 214, 150], G: [196, 140, 84], l: [255, 246, 214], y: GLASS, o: pale }
    this.inks = Object.fromEntries(Object.entries(inks).map(([k, c]) => [k, packed(c[0], c[1], c[2])]))
  }

  /* From his soles up; 0 is the dark line about him. */
  private cells(frame: number, left: boolean): Cells {
    const key = frame * 2 + (left ? 1 : 0)
    const was = this.made.get(key)
    if (was !== undefined) {
      return was
    }
    const rows = FRAMES[frame]
    const [w, h] = [rows[0].length, rows.length]
    const at = (i: number, j: number): string => rows[j]?.[left ? w - 1 - i : i] ?? '.'
    const out: [number, number, number][] = []
    for (let j = -1; j <= h; j++) {
      for (let i = -1; i <= w; i++) {
        const q = at(i, j)
        if (q !== '.' || at(i - 1, j) !== '.' || at(i + 1, j) !== '.' || at(i, j - 1) !== '.' || at(i, j + 1) !== '.') {
          out.push([i - (w >> 1), j - h, q === '.' ? 0 : this.inks[q]])
        }
      }
    }
    this.made.set(key, out)
    return out
  }

  /* x, y: where the soles are in the picture; `g` how large the yard is there. */
  paint(s: Screen, one: Person, X: number, Y: number, g: number): void {
    const [x, y] = [Math.round(X + one.x * g), Math.round(Y + (one.y - one.hop) * g)]
    if (x < -40 || y < -60 || x > s.w + 40 || y > s.h + 60) {
      return
    }
    if (one.cord !== null) {
      s.stroke(x, y - 8 * g, X + one.cord.x * g, Y + one.cord.y * g, CORD, 0.8)
    }
    if (g < 0.7) {
      this.small(s, one, x, y, g)
      return
    }
    const frame = one.how === 'float' ? FRAMES.length - 1 : one.how === 'step' ? Math.floor(one.gait * 4) % LEGS.side.length : 0
    for (const [i, j, c] of this.cells(frame, one.left)) {
      const [a, b] = [Math.round(i * g), Math.round(j * g)]
      if (c === 0) {
        s.ink(x + a, y + b, OUTLINE, 0.62)
      } else if (x + a >= 0 && x + a < s.w && y + b >= 0 && y + b < s.h) {
        s.px32[(y + b) * s.w + x + a] = c
      }
    }
    if (one.bears) {
      this.sheet(s, x + (one.left ? -30 : 4), y - 14)
    }
  }

  private sheet(s: Screen, x: number, y: number): void {
    for (let j = 0; j < 9; j++) {
      for (let i = 0; i < 26; i++) {
        s.ink(x + i, y + j, i % 25 === 0 || j % 8 === 0 ? FRAME[3] : SHEET)
      }
    }
  }

  private small(s: Screen, one: Person, x: number, y: number, g: number): void {
    const { pale, fill, deep } = this.dyes
    const h = Math.max(2, Math.round(16 * g))
    const w = Math.max(1, Math.round(6 * g))
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        s.ink(x + i, y - h + j, j === 0 ? pale : j < h * 0.6 ? fill : deep)
      }
    }
    s.ink(x + (one.left ? 0 : w - 1), y - h, GLASS)
  }

  /* The light of their work: a still blue bead. */
  arc(s: Screen, one: Person, X: number, Y: number, g: number): void {
    const side = one.left ? -1 : 1
    const [x, y] = [Math.round(X + (one.x + side * 11) * g), Math.round(Y + (one.y - (one.how === 'float' ? 9 : 3)) * g)]
    s.glow(x, y, 4 + 17 * g, ARC, 0.7, 5)
    s.glow(x, y, 1.5 + 4.5 * g, ARC_MID, 0.9, 4)
    s.ink(x, y, WHITE)
    if (g >= 1) {
      EMBERS.forEach(([i, j]) => s.ink(x + i, y + j, EMBER, 0.7))
    }
  }
}
