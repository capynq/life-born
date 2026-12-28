import type { Cell } from '../land/here'
import { apart } from '../village/lay/lie'
import type { Table } from '../village/meet/giving'
import { sewnFor, takesCloth, type Home } from '../suit/offer/given'
import { GIFT } from '../village/meet/meet.constants'
import type { Bench } from './bench'
import { GIVEN, isBall, type Item, type Thing } from './things/load'
import type { Loose } from './things/loose'

/* What lies between him and those who live here: what he has set down for them to take, and what they set down for him. */
export class HandTable implements Table {
  constructor(private readonly bench: Bench, private readonly loose: Loose) {}

  /* What he handed to one of them, and a ball of water left near them. What she is mended with they never take by themselves, nor anything that lies about her. */
  get laid(): readonly Thing[] {
    const { yard, ship } = this.bench
    return yard.things.filter((k) => k.air === null && (k.given === true || (k.laid === true && isBall(k.kind) && apart(k, ship) > GIFT.ship)))
  }

  take(k: Thing): Item {
    this.loose.drop(k)
    return { kind: k.kind, shape: k.shape, id: k.id, given: k.given === true }
  }

  /* What a village has sewn for him. */
  sewn(home: Home): Item | null {
    return sewnFor(this.bench, home)
  }

  give(item: Item, at: Cell, by = ''): void {
    const { kind, shape, id } = item
    if (kind === 'cloak') {
      takesCloth(this.bench, this.loose, item, at, by)
      return
    }
    this.loose.toss({ kind, shape, id }, at, { z: 5, vc: 0, vr: 0, vz: 0 }, { whole: true })
  }

  forget(): void {
    for (const k of this.bench.yard.things.filter((q) => q.id === GIVEN || ((q.laid === true || q.whole === true) && isBall(q.kind)))) {
      this.loose.drop(k)
    }
  }
}
