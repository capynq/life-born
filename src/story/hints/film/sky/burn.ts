import { mix } from '../../../base/math'
import { FAR_INK } from '../../../paint/space'
import { ring, ship, space, world } from '../cast'
import { BLUE } from '../film.constants'
import type { Film } from '../films'

const HER = { x: 13, on: 25, y: 22, len: 19 } as const
const TO = { x: 53, y: 21, from: 2, r: 9 } as const
/* Lines that rush by: how many, and how long at the most. */
const RUSH = { count: 9, long: 15 } as const

/* The ringed world is a dot far off; at the key her fire grows long, space rushes by, and it comes near. */
export const BURNS: Film = { lasts: 3.2, down: [0.26, 0.84], still: [0.14, 0.7], play: (k) => {
  const burns = k.at(0.26, 0.36) * (1 - k.at(0.84, 0.92))
  const f = k.at(0.3, 0.86)
  space(k, 6 * k.f + 70 * f * f)
  const r = mix(TO.from, TO.r, f * f)
  world(k, TO.x, TO.y, r, FAR_INK.temperate)
  ring(k, TO.x, TO.y, r + 3)
  for (let n = 0; n < RUSH.count && burns > 0.05; n++) {
    const y = 4 + ((n * 17) % 37)
    const x = 58 - ((k.t * 90 + n * 23) % 74)
    for (let i = 0; i < RUSH.long * burns; i++) {
      k.s.ink(Math.round(x + i), y, BLUE, 0.55 * burns * (1 - i / RUSH.long))
    }
  }
  ship(k, { x: mix(HER.x, HER.on, f), y: HER.y, heading: 0, len: HER.len + burns, fire: mix(0.55, 1, burns) * (1 - k.at(0.9, 0.97)), boost: burns })
} }
