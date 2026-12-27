import { gap, ground } from '../../hints/film/cast'
import { hero } from '../../hints/film/figures'
import type { Film } from '../../hints/film/films'
import type { Stage } from '../../hints/film/stage'
import { shadeInk } from '../../land/near/figure/cast'
import { Puppet } from '../../land/near/figure/puppet'
import { EDGE } from '../../village/folk/folk.constants'
import { BeastBody } from '../body/beastBody'
import { ROOM } from '../body/body.constants'
import { kindOf } from '../body/kinds'
import { poseOf, type Pose } from '../body/pose'
import { DRAWN } from '../paint/paint.constants'
import { SEAT } from '../ride/ride.constants'
import { FILMED, RUNS } from './hints.constants'

const LINE = shadeInk(EDGE, DRAWN.line)
const KIND = kindOf(FILMED.seed, FILMED.plan)
const body = new BeastBody()
const puppet = new Puppet()
const arc = (f: number): number => Math.sin(f * Math.PI)

/* The game's own beast, its feet at x, y, with him on its back if he is. */
function beast(k: Stage, x: number, y: number, pose: Partial<Pose>, sits: boolean): void {
  const held = poseOf({ yaw: 0.12, ...pose })
  puppet.begin(1, ROOM.wide, ROOM.high, ROOM.low, FILMED.sun)
  body.draw(puppet, KIND, held)
  puppet.finish(LINE)
  const { cells, w, box, left, top } = puppet
  for (let j = box.j0; j < box.j1; j++) {
    for (let i = box.i0; i < box.i1; i++) {
      const c = cells[j * w + i]
      if (c !== 0) {
        k.s.ink(Math.round(x) + left + i, Math.round(y) + top + j, [c & 255, (c >>> 8) & 255, (c >>> 16) & 255], (c >>> 24) / 255)
      }
    }
  }
  if (sits) {
    const seat = body.seat(KIND, held)
    hero(k, x + seat.x, y - seat.u + SEAT.hips - SEAT.above, { sits })
  }
}

/* What the keys do while a beast bears him: it leaps, over what it would not walk into, and he gets off. */
export const BORNE_ON: Record<'bound' | 'dismount', Film> = {
  bound: { lasts: 3, down: [0.2, 0.36], still: [0.12, 0.52], play: (k) => {
    const f = k.f
    const up = (f - 0.3) / 0.36
    const air = up > 0 && up < 1
    const x = RUNS.from + (RUNS.to - RUNS.from) * k.at(0, 1)
    ground(k)
    gap(k, 22, 36)
    beast(k, x, RUNS.foot - (air ? arc(up) * RUNS.high : 0), air ? { going: 1, run: 1, phase: 0.1 } : { going: 1, run: 1, phase: f * 5 }, true)
  } },

  dismount: { lasts: 3, down: [0.26, 0.38], still: [0.14, 0.76], play: (k) => {
    const f = k.at(0.36, 0.58)
    ground(k)
    beast(k, RUNS.stays, RUNS.foot - 3, { look: k.at(0.6, 0.8) * -0.5 }, f === 0)
    if (f > 0) {
      hero(k, RUNS.stays - RUNS.down * f, RUNS.foot - 12 * (1 - f) - arc(f) * 5, { left: true, lift: f < 1 ? (0.5 - f) * 160 : undefined })
    }
  } },
}
