import { hash, mix } from '../../base/math'
import type { Herd } from '../../beasts/herd/herd'
import { stands, type Land } from '../../beasts/herd/footing'
import type { Ground } from '../../land/ground/ground'
import { MIDDLE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { CORE } from '../../land/edge/edge.constants'
import { apart, isEven } from '../../village/lay/lie'
import { DEN } from '../hunters.constants'
import { reachFrom } from '../reach'

/* What a den keeps clear of: her, the herds, and `lies`, all that is strewn about. */
export interface Sites {
  readonly ship: Cell
  readonly herds: readonly Herd[]
  readonly lies: readonly Cell[]
}

/* Where they sleep: dry and even ground of this piece's own, far from her, from every fire and from where a herd lives; clear of all that lies about; from there they must come to where she stands, or else to a herd or a village. Null where there is no such place. */
export function denOn(land: Land, g: Ground, seed: number, { ship, herds, lies }: Sites): Cell | null {
  const on = [ship, ...herds.map((h) => h.home), ...g.hamlets.map((h) => h.hearth)].map((at) => reachFrom(land.here, g, at))
  const lie = { w: g.w, h: g.rows, top: g.floor, wet: g.wet }
  let second: Cell | null = null
  for (let k = 0; k < DEN.tries; k++) {
    const at = { col: Math.round(mix(CORE.left, CORE.right, hash(seed + k, 341))), row: Math.round(mix(CORE.top + DEN.r, CORE.bottom - DEN.r * 2, hash(seed + k, 343))) }
    const far = apart(at, MIDDLE) > DEN.r * 5 && apart(at, ship) > DEN.ship && g.hamlets.every((h) => apart(h.hearth, at) > DEN.hearth) && herds.every((h) => apart(h.home, at) > DEN.herd)
    if (far && stands(land, at) && [g.trees, g.stones, lies].every((all) => all.every((k) => apart(k, at) > DEN.r)) && isEven(lie, at, DEN.r, DEN.even)) {
      if (on[0](at)) {
        return at
      }
      second ??= on.some((k) => k(at)) ? at : null
    }
  }
  return second
}
