import { bare, hollow, type Great, type Lode } from './family'
import { WORTH } from './rock/rock.constants'
import type { Load } from '../station/loads/carry.constants'

/* What was done on one rock: which lumps are hers or gone, whether its slab fell, whether her hooks hold there for good. */
interface RockKept {
  taken: number[]
  fell?: true
  set?: true
}

/* As a save keeps it: her ore in small pieces, and the rocks of the star she is at. */
export interface BeltState {
  ore: number
  sysId: number
  rocks: Record<number, RockKept>
}

export const worthOf = (load: Load): number => (load === 'ore' ? 1 : load.startsWith('lump') ? WORTH : 0)

/* What she has of the belts. The ore outlasts a star, the rocks are those of this one. */
export class BeltBook {
  ore = 0
  private sysId = -1
  private rocks: Record<number, RockKept> = {}

  /* At a star: its rocks are as they were left, if it is the same one. */
  open(sysId: number, family: readonly Great[]): void {
    if (sysId !== this.sysId) {
      this.sysId = sysId
      this.rocks = {}
    }
    for (const g of family) {
      const kept = this.rocks[g.hue]
      if (kept === undefined || g.slab === null) {
        continue
      }
      if (kept.fell === true) {
        bare(g)
      }
      for (const k of kept.taken) {
        g.lodes[k].there = false
        hollow(g, g.lodes[k])
      }
    }
  }

  of(g: Great): RockKept {
    return (this.rocks[g.hue] ??= { taken: [] })
  }

  /* A lump is hers, or a part of it, or it drifted away before his eyes: it is not in its seam any more. */
  take(g: Great, l: Lode): void {
    if (!this.took(g, l)) {
      this.of(g).taken.push(g.lodes.indexOf(l))
    }
  }

  took(g: Great, l: Lode): boolean {
    return this.rocks[g.hue]?.taken.includes(g.lodes.indexOf(l)) === true
  }

  holds(g: Great): boolean {
    return this.rocks[g.hue]?.set === true
  }

  get state(): BeltState | undefined {
    return this.ore === 0 && Object.keys(this.rocks).length === 0 ? undefined : { ore: this.ore, sysId: this.sysId, rocks: structuredClone(this.rocks) }
  }

  restore(kept: BeltState | undefined): void {
    this.ore = kept?.ore ?? 0
    this.sysId = kept?.sysId ?? -1
    this.rocks = structuredClone(kept?.rocks ?? {})
  }
}
