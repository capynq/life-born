import { mix } from '../../../base/math'
import { ring, ship, space } from '../cast'
import { DECK, WARM } from '../film.constants'
import type { Film } from '../films'
import { hull } from '../stationFilms'

const LIES = { x: 42, y: DECK.top - 15 } as const
const COMES = { x: 9, y: 10, heading: 0.35 } as const
const PIECE = { from: 25, to: 60 } as const

/* A station of open space is ringed; at the key she flies to its clamp and lies there upright. */
export const DOCKS: Film = { lasts: 3.8, down: [0.2, 0.32], still: [0.18, 0.86], play: (k) => {
  const f = k.at(0.32, 0.74)
  const eased = f * f * (3 - 2 * f)
  const home = k.f > 0.74
  space(k, eased * 5)
  hull(k, PIECE.from, PIECE.to, DECK.top)
  if (!home) {
    ring(k, LIES.x, LIES.y, 15)
  }
  ship(k, { x: mix(COMES.x, LIES.x, eased), y: mix(COMES.y, LIES.y, eased), heading: mix(COMES.heading, -Math.PI / 2, k.at(0.5, 0.74)), len: mix(17, 29, eased), fire: k.at(0.3, 0.4) * (1 - k.at(0.56, 0.7)) })
  if (home) {
    k.s.glow(LIES.x, LIES.y - 4, 12, WARM, 0.8 * k.at(0.74, 0.82), 5)
  }
  k.hand(LIES.x, LIES.y)
} }
