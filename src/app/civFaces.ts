import { STAGE } from '../systems/civ/config'
import type { FaceLook } from '../ui/faces/kit'
import { ChargeBook } from '../ui/shieldCharge'
import type { Charge } from '../ui/shieldCharges.constants'
import type { CivBook } from './civBook'
import type { CivShields } from './civShields'

export interface CivFacesDeps {
  seed: number
  book: Pick<CivBook, 'civs'>
  shields: Pick<CivShields, 'lookOf' | 'knownOrigin'>
}

/* The one place that knows what a people looks like (LB-134). Its body, home and state are its shield's (CivShields), so face and shield always agree.

   Peoples of one charge are told apart by `turn`: how many peoples with a lower id were dealt the same charge, born on a world or broken away alike. Ids are handed out in order and every people there ever was is a row or an epitaph, so the turn hangs on nothing but the seed and the origins of the peoples before it, none of which ever change: not later peoples, nor a reload, nor the order in which facts arrive can move it. Peoples are learnt in id order, stopping at the first whose origin is still unknown; until then, and while a living people has no map colour yet, there is no look rather than one that would change. */
export class CivFaces {
  private readonly charges: ChargeBook
  private readonly turns: number[] = []
  private readonly dealt = new Map<Charge, number>()

  constructor(private readonly d: CivFacesDeps) {
    this.charges = new ChargeBook(d.seed)
  }

  lookOf(civ: number, gone: boolean): FaceLook | null {
    this.learn(civ)
    const turn = this.turns[civ]
    if (turn === undefined) {
      return null
    }
    const { home, charge, stars, brokeAway, hue } = this.d.shields.lookOf(civ, gone)
    if (!gone && hue < 0) {
      return null
    }
    /* An epitaph keeps only whether a people reached the stars, and no map colour. */
    const stage = gone ? (stars ? STAGE.starfaring : STAGE.rising) : (this.d.book.civs.get(civ)?.stage ?? STAGE.rising)
    return { seed: this.d.seed, civ, charge, turn, home, brokeAway, stage, hue: gone ? -1 : hue, gone }
  }

  private learn(civ: number): void {
    for (let id = this.turns.length; id <= civ; id++) {
      const origin = this.d.shields.knownOrigin(id)
      if (origin === undefined) {
        return
      }
      const charge = this.charges.of(id, origin)
      const turn = this.dealt.get(charge) ?? 0
      this.dealt.set(charge, turn + 1)
      this.turns.push(turn)
    }
  }
}
