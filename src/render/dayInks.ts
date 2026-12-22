import type { Light } from './closeFrame'
import { PALETTE_SIZE } from './palette'
import { DAY_LIT_FROM, NIGHT_INKS } from './smallWorld.constants'
import type { Look } from './planetGeometry'

const lit = new Uint16Array(PALETTE_SIZE)
const low = new Uint16Array(PALETTE_SIZE)

function mostOf(counts: Uint16Array, not: number): number {
  let best = -1
  for (let ink = 0; ink < counts.length; ink++) {
    if (ink !== not && counts[ink] > 0 && !NIGHT_INKS.includes(ink) && (best < 0 || counts[ink] > counts[best])) {
      best = ink
    }
  }
  return best
}

/* The two inks a painted world is mostly made of on its day side, the brighter-lit one first: what it shows while it is only four pixels; `otherwise` for a world with no day to be seen. */
export function dayInksOf(pixels: Uint8Array, width: number, cx: number, cy: number, r: number, light: Light, otherwise: Look): Look {
  lit.fill(0)
  low.fill(0)
  const reach = Math.floor(r)
  for (let dy = -reach; dy < reach; dy++) {
    for (let dx = -reach; dx < reach; dx++) {
      const toLight = ((dx + 0.5) * light.x + (dy + 0.5) * light.y) / r
      if (Math.hypot(dx + 0.5, dy + 0.5) > r - 1 || toLight < 0) {
        continue
      }
      const ink = pixels[(cy + dy) * width + cx + dx]
      if (toLight > DAY_LIT_FROM) {
        lit[ink]++
      } else {
        low[ink]++
      }
    }
  }
  const first = mostOf(lit, -1)
  const second = mostOf(low, first)
  const day = first < 0 ? second : first
  if (day < 0) {
    return otherwise
  }
  return { lit: day, shade: second < 0 ? day : second }
}
