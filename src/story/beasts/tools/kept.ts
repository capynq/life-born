import type { Bench } from '../../hands/bench'
import type { Beast } from '../herd/beast'
import type { Herd } from '../herd/herd'
import { KEPT } from './tools.constants'

/* What a world remembers of its beasts, by the numbers of what was found there: which are dead, and how often each was fed. */
export class Kept {
  constructor(private readonly bench: Pick<Bench, 'finds' | 'yard'>) {}

  idOf(what: number, { spot, which }: Herd, n: number): number {
    return what + spot * KEPT.spot + which * KEPT.herd + n
  }

  is(id: number): boolean {
    const { finds, yard: { key } } = this.bench
    return key !== null && finds.gone(key, id)
  }

  notes(id: number, on = true): void {
    const { finds, yard: { key } } = this.bench
    if (key !== null) {
      finds[on ? 'take' : 'frees'](key, id)
    }
  }

  /* The herds as he left them. */
  recalls(herds: readonly Herd[]): void {
    for (const herd of herds) {
      for (const who of [...herd.beasts]) {
        if (this.is(this.idOf(KEPT.dead, herd, who.id))) {
          herd.loses(who, true)
          continue
        }
        who.fed = Array.from({ length: KEPT.most }, (_, n) => n).filter((n) => this.is(this.idOf(KEPT.fed, herd, who.id * KEPT.each + n))).length
      }
    }
  }

  died(herd: Herd, who: Beast): void {
    this.notes(this.idOf(KEPT.dead, herd, who.id))
  }

  /* It was fed, or has cause to forget it. */
  feeds(herd: Herd, who: Beast, by: number): void {
    who.fed = Math.max(0, Math.min(KEPT.most, who.fed + by))
    for (let n = 0; n < KEPT.most; n++) {
      this.notes(this.idOf(KEPT.fed, herd, who.id * KEPT.each + n), n < who.fed)
    }
  }
}
