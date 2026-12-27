import { ground } from '../../hints/film/cast'
import { hero } from '../../hints/film/figures'
import type { Film } from '../../hints/film/films'
import type { Stage } from '../../hints/film/stage'
import type { Spot } from '../arcs/arcs'
import { crawls, trace, zigzag } from '../paint/paintArcs'
import { paintLamp } from '../paint/paintLamps'
import { paintStaff } from '../paint/staff'
import { VOLT } from '../rod.constants'
import { LAMP } from '../storm/storm.constants'
import { PLAYS } from './hints.constants'

function crack({ s, t, f }: Stage, from: Spot, to: Spot, at: number): void {
  const a = 1 - (f - at) / 0.13
  if (f < at || a <= 0) {
    return
  }
  const line = zigzag(from, to, 7, Math.floor(t * PLAYS.beats))
  trace(s, line, VOLT.own, a, 1)
  trace(s, line, VOLT.core, a)
  s.glow(to.x, to.y, 12, VOLT.own, a, 5)
}

/* Light gathers on the rod while the key is down; let go it leaps to a dead lamp, and on to the next. */
export const LEAPS_ON: Film = { lasts: 3.4, down: [0.14, 0.44], still: [0.4, 0.62], play: (k) => {
  const { him, hand, glass, lamps } = PLAYS
  const share = k.f < 0.44 ? k.at(0.14, 0.42) : 0
  const up = k.in(0.1, 0.72)
  const woken = [k.at(0.48, 0.56), k.at(0.58, 0.66)]
  const heads = lamps.map(({ x, y }) => ({ x: x + glass.x, y: y - glass.up }))
  ground(k)
  lamps.forEach((lamp, n) => {
    paintLamp(k.s, lamp.x, lamp.y, lamp, woken[n])
    k.s.glow(heads[n].x, heads[n].y, 13, LAMP.glow, 0.75 * woken[n], 5)
  })
  hero(k, him.x, him.y)
  const tip = paintStaff(k.s, up ? { x: him.x + hand.x - hand.back, y: him.y - hand.up + 1, turn: -0.1, full: k.f < 0.44 ? 1 : 0.5, lit: share } : { x: him.x + 4, y: him.y - 1, turn: -Math.PI / 2 + 0.12, full: k.f < 0.44 ? 1 : 0.5, lit: 0 })
  if (share > 0.1) {
    crawls(k.s, tip.x, tip.y, 3 + 3 * share, share, k.t)
  }
  crack(k, tip, heads[0], 0.44)
  crack(k, heads[0], heads[1], 0.54)
} }
