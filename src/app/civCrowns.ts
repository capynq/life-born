import { shownAt } from '../render/glass/ease'
import { CROWN_KEEP_PX, CROWN_ROOM_PX, CROWNS_MAX } from '../render/glass/glass.constants'
import { HELD, type HeldStars } from '../render/glass/held'

export interface CrownLook {
  zoom: number
  alpha: number
  /* The one people that may wear one while it is chosen, -1 for all. */
  only: number
  sizeOf(civ: number): number
}

/* Which capitals wear a crown (LB-133): the biggest peoples', at most CROWNS_MAX, none beside another. One that wore it keeps it while a little less room is left, so no two take turns. Chosen here and not as it is drawn, because the banners keep clear of the crowns. */
export class CivCrowns {
  private worn = new Set<number>()

  /* The places in `held` of the capitals that wear one now. */
  pick(held: HeldStars, look: CrownLook): number[] {
    const next = new Set<number>()
    const out: number[] = []
    const capitals: number[] = []
    for (let k = 0; k < held.n && look.alpha > 0; k++) {
      if ((held.flags[k] & HELD.capital) !== 0 && (look.only < 0 || held.civ[k] === look.only) && shownAt(held.id[k], look.zoom)) {
        capitals.push(k)
      }
    }
    capitals.sort((p, q) => look.sizeOf(held.civ[q]) - look.sizeOf(held.civ[p]) || held.civ[p] - held.civ[q])
    for (const k of capitals) {
      if (next.size >= CROWNS_MAX) {
        break
      }
      const room = this.worn.has(held.civ[k]) ? CROWN_KEEP_PX : CROWN_ROOM_PX
      if (out.every((o) => Math.hypot(held.x[o] - held.x[k], held.y[o] - held.y[k]) >= room)) {
        next.add(held.civ[k])
        out.push(k)
      }
    }
    this.worn = next
    return out
  }
}
