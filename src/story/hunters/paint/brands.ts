import type { Screen } from '../../base/screen'
import { NearScreen } from '../../land/near/nearScreen'
import type { Here, Standing } from '../../land/here'
import { pool } from '../../land/view/pool'
import { paintFlame, swayOf } from '../../village/folk/fires'
import { FLAME } from '../../village/folk/folk.constants'
import { fineFlame } from '../../village/folk/near/fineFlame'
import type { Person } from '../../village/folk/person'
import { BRAND } from './paint.constants'

const placeOf = (here: Here, who: Person): { x: number; y: number } => ({ x: here.x(who.col) + (who.left ? -BRAND.side : BRAND.side), y: here.y(who.row, who.col) })

/* The brand he holds up against the dark. */
export function standingWatch(p: Screen, here: Here, brands: readonly Person[], t: number): Standing[] {
  return brands.map((who) => ({
    row: who.row + 0.1,
    paint: () => {
      const { x, y } = placeOf(here, who)
      p.spread(x - 1, y - BRAND.to, x + 1, y - BRAND.from, 1, (X) => (Math.abs(X - x) < 0.6 ? BRAND.wood : null))
      const flame = { x, y: y - BRAND.to, half: BRAND.half, high: BRAND.high }
      if (p instanceof NearScreen && p.fine > 1) {
        fineFlame(p, flame, t, who.id)
      } else {
        paintFlame(Math.round(x), Math.round(flame.y), flame.half, flame.high, t, who.id, (i, j, c) => p.ink(i, j, c))
      }
    },
  }))
}

/* Its light on the ground about him. */
export function glowWatch(p: Screen, here: Here, brands: readonly Person[], dark: number, t: number): void {
  for (const who of brands) {
    const { x, y } = placeOf(here, who)
    const much = dark * swayOf(t, who.id)
    pool(p, x, y + 2, BRAND.pool, FLAME[1], 0.32 * much, 6)
    p.glow(x, y - BRAND.to - 2, 11, FLAME[1], 0.35 * much, 5)
  }
}
