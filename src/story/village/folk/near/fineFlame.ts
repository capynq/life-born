import { hash, mix, packed, smooth } from '../../../base/math'
import type { NearScreen } from '../../../land/near/nearScreen'
import { FIRE, FLAME } from '../folk.constants'

const INKS = FLAME.map((c) => packed(c[0], c[1], c[2]))
/* So many tongues to each side of its middle; each stands out by so much of the height; how far its tips lean about. */
const TONGUES = { side: 1.7, deep: 0.62, leans: 1.5, sways: 3.1 } as const
/* Up to these shares of the height at a place each of the inks goes, from the hottest on, in its middle; to its sides the hot ones end sooner. */
const BANDS = [{ up: 0.2, cools: 2.4 }, { up: 0.46, cools: 1.15 }, { up: 0.76, cools: 0.6 }, { up: 1, cools: 0 }] as const

export interface Burns {
  /* Its foot in the middle, half its width, and how high it is. */
  x: number
  y: number
  half: number
  high: number
}

/* A flame from near: pointed tongues that rise, lean and sink, in clean bands of heat. Column by column from its foot up. */
export function fineFlame(p: NearScreen, { x, y, half, high }: Burns, t: number, seed: number, hides?: (i: number, j: number) => boolean): void {
  const { fine } = p
  const foot = Math.round(p.down(y + 1))
  const mid = p.across(x + 0.5)
  const beat = t * FIRE.flick * 0.5
  const step = Math.floor(beat)
  const tall = (n: number): number => mix(hash(step * 31 + n * 7, seed), hash((step + 1) * 31 + n * 7, seed), smooth(0, 1, beat - step))
  const wide = Math.ceil((half + 0.6) * fine)
  for (let i = -wide; i <= wide; i++) {
    const u = i / wide
    const at = u * TONGUES.side + 0.5
    const n = Math.floor(at)
    /* Pointed in its middle, where the tongue stands, and low between two. */
    const point = 1 - Math.abs((at - n) * 2 - 1) ** 1.4
    const up = high * fine * Math.sqrt(1 - u * u) * (0.42 + 0.58 * tall(n)) * (1 - TONGUES.deep * (1 - point))
    const round = fine * half * 0.3 * (1 - Math.sqrt(1 - u * u))
    const cool = u * u
    let from = 0
    for (let k = 0; k < BANDS.length; k++) {
      const { up: most, cools } = BANDS[k]
      const to = Math.round(up * most * Math.max(0, 1 - cools * cool))
      /* Cell row by cell row, each leaning as a whole. */
      for (let j = from, many = 0; j < to; j += many) {
        const row = Math.floor(j / fine)
        many = Math.min(fine * (row + 1), to) - j
        const lean = Math.sin(t * TONGUES.sways + seed + row * 0.4) * TONGUES.leans * (row / high) ** 1.5 * fine
        const X = Math.round(mid + i + lean)
        const Y = foot - Math.round(round) - j - many
        if (hides?.(Math.floor(X / fine), Math.floor(Y / fine)) !== true) {
          p.block(X, Y, 1, many, INKS[INKS.length - 1 - k], 1)
        }
      }
      from = Math.max(from, to)
    }
  }
}
