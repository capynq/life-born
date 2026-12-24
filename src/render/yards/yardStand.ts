import { smoothstep } from '../flight'
import { EASE_S } from '../guard/guard.constants'
import { sharesOf } from './drawYard'
import type { Slip, YardSite } from './yardRule'
import { FOUND_SHARE } from './yards.constants'

/* The yards as they stood in the last draws (LB-143, step 9). YardScene says who has one; which world that is can hang on the drawn system alone, and of two peoples over one world only one shows. So a yard that gives way here shrinks where it was, with the hulls it had when its builders were last seen, and one that was hidden grows. */

export interface Standing {
  /* The world it hangs by. */
  slot: number
  site: YardSite
  /* What stood in its slips when its builders were last seen. */
  slips: readonly Slip[]
  /* How far it is there beside its site's own parts, 0 to 1. */
  level: number
  /* Whether it is still to stand here; one that is not gives way. */
  wanted: boolean
}

interface Held extends Standing {
  sysId: number
  run: number
}

export class YardStand {
  private readonly held = new Map<string, Held>()
  /* The draw each system was last seen in and the clock then. */
  private readonly seen = new Map<number, { draw: number; clock: number }>()
  private draws = 0

  /* A new draw begins: what was not in the last one is let go, so that it stands at once when it is seen again. */
  begin(): void {
    for (const [sysId, { draw }] of this.seen) {
      if (draw < this.draws) {
        this.seen.delete(sysId)
      }
    }
    for (const [key, h] of this.held) {
      if (!this.seen.has(h.sysId)) {
        this.held.delete(key)
      }
    }
    this.draws++
  }

  forget(): void {
    this.held.clear()
    this.seen.clear()
  }

  /* The world a people's builders left from while they still did; undefined when none was seen. */
  worldOf(sysId: number, civ: number): number | undefined {
    for (const h of this.held.values()) {
      if (h.sysId === sysId && h.wanted && h.site.civ === civ && h.site.swarm !== null) {
        return h.slot
      }
    }
    return undefined
  }

  /* The yards of a system now, those of `want` (by the world of each) first and then what gives way. With the clock standing, as under reduced motion, nothing is on its way. */
  step(sysId: number, want: ReadonlyMap<number, YardSite>, clock: number): Standing[] {
    const last = this.seen.get(sysId)
    const past = last === undefined ? 0 : clock - last.clock
    this.seen.set(sysId, { draw: this.draws, clock })
    for (const [slot, site] of want) {
      const key = `${sysId}:${slot}:${site.civ}`
      const h = this.held.get(key)
      if (h === undefined) {
        const comes = past > 0 && sharesOf(site, [], clock).share > FOUND_SHARE
        this.held.set(key, { sysId, slot, site, slips: [], run: comes ? 0 : 1, level: 1, wanted: true })
      } else {
        h.site = site
      }
    }
    const out: Held[] = []
    for (const [key, h] of this.held) {
      if (h.sysId !== sysId) {
        continue
      }
      const wanted = want.get(h.slot)?.civ === h.site.civ
      if (past > 0) {
        h.run = Math.min(1, Math.max(0, h.run + (wanted ? past : -past) / EASE_S))
      } else if (wanted !== h.wanted || past < 0) {
        h.run = wanted ? 1 : 0
      }
      h.wanted = wanted
      h.level = smoothstep(h.run)
      if (h.run <= 0 && !wanted) {
        this.held.delete(key)
      } else {
        out.push(h)
      }
    }
    return out.sort((a, b) => Number(b.wanted) - Number(a.wanted))
  }
}
