import { FAR_INK } from '../../../paint/space'
import { ring, ship, space, world } from '../cast'
import { BLUE } from '../film.constants'
import type { Film } from '../films'

const TO = { x: 45, y: 28, r: 9 } as const
const HER = { from: -8, rests: 23, y: 14, len: 20, nose: 11 } as const
/* The puffs of her brakes: how many, and how far they go before her. */
const PUFFS = { count: 8, far: 13, wide: 0.42 } as const

/* She comes in fast; at the key her brakes blow before her nose, and she stands beside the ringed world. */
export const BRAKES: Film = { lasts: 3.4, down: [0.24, 0.62], still: [0.36, 0.86], play: (k) => {
  const runs = Math.min(1, k.f / 0.24)
  const rests = 1 - (1 - k.at(0.12, 0.66)) ** 2
  const x = HER.from + (HER.rests - HER.from) * Math.max(runs * 0.34, rests)
  space(k, 40 * Math.min(k.f, 0.24) + 14 * rests)
  world(k, TO.x, TO.y, TO.r, FAR_INK.temperate)
  ring(k, TO.x, TO.y, TO.r + 3)
  if (k.f < 0.3) {
    for (let n = 0; n < 3; n++) {
      for (let i = 0; i < 7; i++) {
        k.s.ink(Math.round(x - 14 - i), HER.y - 4 + n * 4, BLUE, 0.5 * (1 - i / 7) * (1 - k.at(0.2, 0.3)))
      }
    }
  }
  ship(k, { x, y: HER.y, heading: 0, len: HER.len, fire: k.f < 0.2 ? 0.7 : 0 })
  for (let n = 0; n < PUFFS.count && k.down; n++) {
    const g = (k.t * 2.6 + n / PUFFS.count) % 1
    const side = n % 2 === 0 ? 1 : -1
    k.s.add(x + HER.nose + g * PUFFS.far, HER.y + side * (2 + g * PUFFS.far * PUFFS.wide), ...BLUE, (1 - g) * 0.95)
  }
} }
