import type { Spot } from '../../hints/cue'
import type { Stage } from '../../hints/film/stage'
import { shadeInk } from '../../land/near/figure/cast'
import { Puppet } from '../../land/near/figure/puppet'
import { EDGE } from '../../village/folk/folk.constants'
import { BeastBody } from '../body/beastBody'
import type { Kind } from '../body/kind'
import type { Pose } from '../body/pose'
import { DRAWN } from '../paint/paint.constants'
import { FILMED } from './hints.constants'

const LINE = shadeInk(EDGE, DRAWN.line)
const body = new BeastBody()
const puppet = new Puppet()

export const seatOf = (kind: Kind, held: Pose): ReturnType<BeastBody['seat']> => body.seat(kind, held)

/* The game's own beast on the stage of a film, its feet at x, y, as large as it is on the land or by halves larger. Where the middle of its head came to lie. */
export function drawn({ s }: Stage, kind: Kind, held: Pose, x: number, y: number, large: 1 | 1.5 = 1): Spot {
  puppet.begin(large, FILMED.wide, FILMED.high, FILMED.low, FILMED.sun)
  body.draw(puppet, kind, held)
  puppet.finish(LINE)
  const { cells, w, box, left, top } = puppet
  for (let j = box.j0; j < box.j1; j++) {
    for (let i = box.i0; i < box.i1; i++) {
      const c = cells[j * w + i]
      if (c !== 0) {
        s.ink(Math.round(x) + left + i, Math.round(y) + top + j, [c & 255, (c >>> 8) & 255, (c >>> 16) & 255], (c >>> 24) / 255)
      }
    }
  }
  return { x: x + body.face.x * large, y: y - body.face.u * large }
}
