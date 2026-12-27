import { flame, gladness, ground, borne } from '../../hints/film/cast'
import { BORNE, hero, person } from '../../hints/film/figures'
import type { Film } from '../../hints/film/films'
import type { Stage } from '../../hints/film/stage'
import { WELL } from '../hurt.constants'
import { TENDED } from './hints.constants'

/* He comes limping, torn and cracked, and at the key he is whole. */
function comes(k: Stage, arms: boolean, well: number): number {
  const f = k.at(0, 0.3)
  const x = TENDED.him - TENDED.comes * (1 - f)
  const walks = f > 0 && f < 1
  hero(k, x, TENDED.row + (walks && Math.floor(f * 8) % 2 === 1 ? 1 : 0), { gait: walks ? f * 2 : 0, arms, hurts: { marks: well > 0 ? TENDED.whole : TENDED.before } })
  gladness(k, x, TENDED.row - WELL.up, well)
  return x
}

/* With what he bears himself. */
export const MENDS: Film = { lasts: 3.4, down: [0.46, 0.6], still: [0.36, 0.64], play: (k) => {
  ground(k)
  const used = k.at(0.46, 0.58)
  const x = comes(k, used === 0, k.at(0.54, 0.86))
  if (used < 1) {
    borne(k, k.load, x, TENDED.row - BORNE + used * (BORNE - WELL.up))
  }
} }

/* By a fire one who lives there does it. */
export const TENDS: Film = { lasts: 3.4, down: [0.46, 0.6], still: [0.36, 0.64], play: (k) => {
  ground(k)
  const { s, t } = k
  s.glow(TENDED.fire, TENDED.row - 3, TENDED.light, [255, 150, 60], 0.22, 5)
  for (const side of [-1, 0, 1]) {
    flame(k, TENDED.fire + side, TENDED.row, TENDED.fire + side * 2, TENDED.row - 5 - Math.sin(t * 5 + side * 2))
  }
  person(k, TENDED.one - 4 * k.at(0.44, 0.56), TENDED.row, true)
  comes(k, false, k.at(0.54, 0.86))
} }
