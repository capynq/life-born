import { STUFF } from '../../land/near/figure/figure.constants'
import type { Mark as Seen } from '../../land/near/figure/puppet'
import type { Stuff } from '../../land/near/figure/stuff'
import { MARK } from '../hurt.constants'
import { TEAR, WEB } from './paint.constants'

/* How far a place is from a line from the middle of the crack out, that bends once. */
function off(x: number, y: number, [a, long, bend]: readonly [number, number, number]): number {
  const [c, n] = [Math.cos(a), Math.sin(a)]
  const along = x * c + y * n
  const side = -x * n + y * c
  return along < 0 || along > long ? Infinity : Math.abs(side - (along < long * WEB.knee ? along : 2 * long * WEB.knee - along) * bend)
}

/* The crack in the glass from near, and `behind` the one in the shell of his helmet, dark on its white: rays from where it was struck, and round them, on a large one, a ring. `l` to his left, `u` up. */
export function crackAt(l: number, u: number, much: number, behind = false): Stuff | null {
  if (much <= 0) {
    return null
  }
  const [x, y] = [l - WEB.l, u - WEB.u]
  const large = much >= MARK.small
  const rays = large ? WEB.rays : WEB.rays.slice(0, WEB.few)
  const d = Math.min(...rays.map((k) => off(x, y, k)))
  const ring = large && Math.abs(Math.max(Math.abs(x), Math.abs(y)) + 0.4 * Math.min(Math.abs(x), Math.abs(y)) - WEB.ring) < WEB.wide * 0.7
  if (d < WEB.wide || ring) {
    return behind ? STUFF.drum : STUFF.white
  }
  return d < WEB.wide * 2.4 ? (behind ? STUFF.low : STUFF.drum) : null
}

/* A tear across a limb, the lining dark in it and its edge turned up. */
export function tornAt(much: number): Seen | undefined {
  if (much <= 0) {
    return undefined
  }
  const wide = much >= MARK.small ? TEAR.large : TEAR.little
  return (x, _u, d, _at, along) => {
    const far = Math.abs(along - TEAR.at - TEAR.jags * Math.sin(x * TEAR.teeth))
    return d < TEAR.front || far > wide ? null : far > wide * TEAR.edge ? STUFF.drum : STUFF.raw
  }
}
