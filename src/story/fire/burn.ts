import { BAYER, hash } from '../base/math'
import type { HutMask } from './hutMask'

/* Of each point of a house, cell after cell: from what share of the burning on it is black, of 255, and which of the burnt inks it has. */
interface Burn {
  fine: number
  when: Uint8Array
  ink: Uint8Array
}

const made = new WeakMap<HutMask, Burn>()

/* From near it blackens in patches that run into each other, 0 to 1 by when. */
const spreads = (x: number, y: number, dither: number): number => 0.25 * dither + 0.75 * (0.5 + 0.5 * Math.sin(x * 0.55 + 2 * Math.sin(y * 0.31)) * Math.sin(y * 0.62 + 1.7 * Math.sin(x * 0.27)))

export function burnOf(mask: HutMask, fine: number): Burn {
  const old = made.get(mask)
  if (old?.fine === fine) {
    return old
  }
  const { i, j, n } = mask
  const all = n * fine * fine
  const burn = { fine, when: new Uint8Array(all), ink: new Uint8Array(all) }
  const grain = Math.max(1, fine >> 1)
  for (let q = 0; q < all; q++) {
    const k = Math.floor(q / (fine * fine))
    const u = i[k] * fine + (q % fine)
    const v = j[k] * fine + (Math.floor(q / fine) % fine)
    const dither = BAYER[((v & 3) << 2) | (u & 3)]
    burn.when[q] = 255 * 0.9 * (fine === 1 ? dither : spreads(u / fine, v / fine, dither))
    burn.ink[q] = hash(Math.floor(u / grain), Math.floor(v / grain)) > 0.86 ? 2 : (u + v) % (5 * fine) < grain ? 1 : 0
  }
  made.set(mask, burn)
  return burn
}
