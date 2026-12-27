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
  const top = Math.floor(line.ridge.reduce((least, y) => (y < least ? y : least), 0)) - 2
  const w = line.ridge.length
  const out = STAND.x + STAND.out
  const sole = footOf(line, out)
  return Solid.of({
    box: { left: line.left, top, w, h: -top },
    dock: { x: STAND.x, y: Math.round(line.top(STAND.x)) - STAND.up, out, sole },
    hard: [{ x0: line.left, x1: line.left + w, top: (x) => Math.floor(line.top(x)), foot: () => 0 }],
    rooms: [],
    doors: [],
    mast: null,
    wayOut: { x: out, y: sole },
    small: null,
    weighs: { out: 'full', within: 'full' },
  })
}
