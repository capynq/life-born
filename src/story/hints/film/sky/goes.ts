import { mix } from '../../../base/math'
import { FAR_INK } from '../../../paint/space'
import { ring, ship, space, world } from '../cast'
import { WARM } from '../film.constants'
import type { Film } from '../films'

const TO = { x: 46, y: 12, r: 8 } as const
const HER = { x: 14, y: 30, len: 21, small: 9 } as const
/* Her nose looks away from it, then straight at it. */
const LOOKS = { away: -2.75, at: Math.atan2(TO.y - HER.y, TO.x - HER.x) } as const
/* The film's parts: the key that turns her, and the one that sends her. */
const TURNS = [0.08, 0.42] as const
const SENDS = [0.5, 0.9] as const
/* Where her nose looks: so many points, so far apart. */
const SIGHT = { points: 7, from: 13, apart: 3.4 } as const

/* The whole deed: she turns until her nose looks at the ringed world, which answers, and only then she goes there. */
export const GOES: Film = { lasts: 4.6, down: [TURNS[0], SENDS[1]], still: [0.3, 0.74], only: (f, toward) => (f < (TURNS[1] + SENDS[0]) / 2 ? toward : 'w'), play: (k) => {
  const turned = k.at(...TURNS)
  const f = k.at(SENDS[0], 0.96)
  const heading = mix(LOOKS.away, LOOKS.at, turned)
  const on = k.f >= TURNS[1]
  space(k, f * 6)
  world(k, TO.x, TO.y, TO.r, FAR_INK.temperate)
  ring(k, TO.x, TO.y, TO.r + (on ? 4 : 3) + (on ? Math.max(0, 1 - (k.f - TURNS[1]) / 0.08) * 2 : 0))
  if (f < 0.1) {
    for (let n = 0; n < SIGHT.points; n++) {
      const d = SIGHT.from + n * SIGHT.apart
      k.s.ink(Math.round(HER.x + Math.cos(heading) * d), Math.round(HER.y + Math.sin(heading) * d), WARM, on ? 0.95 : 0.5)
    }
  }
  const way = f * 0.82
  ship(k, { x: mix(HER.x, TO.x, way), y: mix(HER.y, TO.y, way), heading, len: mix(HER.len, HER.small, f), fire: k.at(SENDS[0], SENDS[0] + 0.06) * (1 - k.at(0.88, 0.95)) })
  k.hand(TO.x + 1, TO.y)
} }

/* Her nose looks at it already: there is nothing to do but to go. */
export const AHEAD: Film = { lasts: 3, down: [0.16, 0.86], still: [0.1, 0.66], play: (k) => {
  const f = k.at(0.16, 0.94)
  space(k, f * 9)
  world(k, TO.x, TO.y, TO.r, FAR_INK.temperate)
  ring(k, TO.x, TO.y, TO.r + 4)
  const way = f * 0.82
  ship(k, { x: mix(HER.x, TO.x, way), y: mix(HER.y, TO.y, way), heading: LOOKS.at, len: mix(HER.len, HER.small, f), fire: k.at(0.16, 0.24) * (1 - k.at(0.84, 0.94)) })
  k.hand(TO.x + 1, TO.y)
} }
