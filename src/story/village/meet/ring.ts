import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { apart, offBy } from '../lay/lie'
import { CHEER } from '../roles/roles.constants'

/* Where those stand who come to see one of them: in a half ring behind him as the pilot sees it, a step from each other, so that nobody stands before the two. One place for each who comes, or null where there is none left for him. */
export function halfRing(mid: Cell, him: Cell | null, who: readonly Cell[], stands: (at: Cell) => boolean): (Cell | null)[] {
  const x = him === null ? 0 : mid.col - him.col
  const y = him === null ? 0 : (mid.row - him.row) / FORE
  const far = Math.hypot(x, y) || 1
  /* Away from him, and up the picture. */
  const back = Math.atan2(y / far - CHEER.up, x / far)
  const places = Array.from({ length: CHEER.places }, (_, k) => {
    const a = back + (k - (CHEER.places - 1) / 2) * CHEER.turn
    return offBy(mid, Math.cos(a) * CHEER.ring, Math.sin(a) * CHEER.ring)
  }).filter((at) => stands(at) && (him === null || apart(at, him) > CHEER.free))
  return who.map((k) => {
    const at = places.sort((a, b) => apart(a, k) - apart(b, k)).shift()
    return at ?? null
  })
}
