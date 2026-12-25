import { clamp } from '../../base/math'
import { Solid } from '../../station/walk/solid'
import { BODY } from '../../station/walk/walk.constants'
import { STAND } from '../belt.constants'
import type { Great } from '../family'
import type { Outline } from '../look/shape'
import { SURE } from './rock.constants'

/* Where his soles are on uneven ground: on the highest there is under them. */
function footOf(line: Outline, x: number): number {
  let y = Infinity
  for (let k = -BODY.half; k <= BODY.half; k++) {
    y = Math.min(y, Math.floor(line.top(x + k)))
  }
  return y
}

/* The place nearest to one that is pointed at. */
export function standOn({ line }: Great, x: number): { x: number; y: number } {
  const [x0, x1] = line.ends
  const to = Math.round(clamp(x, x0 + SURE, x1 - SURE))
  return { x: to, y: footOf(line, to) }
}

/* The upper side of a great rock as he walks on it. */
export function groundOf(line: Outline): Solid {
  const [x0, x1] = line.ends
  const top = Math.floor(line.ridge.reduce((least, y) => (y < least ? y : least), 0)) - 2
  return new Solid({
    box: { left: line.left, top, w: line.ridge.length, h: -top },
    full: (x, y) => y >= Math.floor(line.top(x)),
    hollow: () => false,
    ends: [x0, x1],
    mast: null,
    start: { x: STAND.x + STAND.out, y: footOf(line, STAND.x + STAND.out) },
    hatch: { x: STAND.x, y: Math.round(line.top(STAND.x)) - STAND.up },
  })
}
