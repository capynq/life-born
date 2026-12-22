import { CIV_FLAG } from '../features/civs/frame'
import type { HueBook } from '../render/civHues'
import { STAGE } from '../systems/civ/config'
import { ChargeBook } from '../ui/shieldCharge'
import type { NodKey } from '../ui/nodText'
import type { HomeKind } from '../ui/shieldCharges.constants'
import { shieldUrl } from '../ui/shieldImage'
import type { ShieldLook } from '../ui/shieldPixels'
import type { CivBook } from './civBook'
import { homeKindAt } from './homeKind'

export interface CivShieldsDeps {
  seed: number
  book: Pick<CivBook, 'civs' | 'epitaphs'>
  hues: Pick<HueBook, 'hueOf' | 'patternOf'>
  /* The nod a people is (civNods.ts), which bears its own charge. */
  nodOf?(civ: number): NodKey | null
}

/* The one place that knows what a people's shield looks like (LB-134): the list, cards, map tags, news, the watch strip and the look-back all ask here, so one people wears one shield everywhere. Where a people comes from (its home world's kind, or that it broke away) never changes, so it is kept once known: from its row in the civ table while it lives, and from its epitaph once it has ended, which carry the same facts. A gone people's cloth is plain, since its texture is handed out with its hue and neither is kept. */
export class CivShields {
  private readonly charges: ChargeBook
  private readonly origins = new Map<number, HomeKind | null>()

  constructor(private readonly d: CivShieldsDeps) {
    this.charges = new ChargeBook(d.seed)
  }

  urlOf(civ: number, gone: boolean, large: boolean): string {
    return shieldUrl(this.lookOf(civ, gone), large)
  }

  lookOf(civ: number, gone: boolean): ShieldLook {
    const { book, hues } = this.d
    const known = this.knownOrigin(civ)
    const origin = known === undefined ? 'land' : known
    const info = book.civs.get(civ)
    const stars = info !== undefined ? info.stage === STAGE.starfaring : (book.epitaphs.get(civ)?.stars ?? false)
    return { home: origin ?? 'land', charge: this.d.nodOf?.(civ) ?? this.charges.of(civ, origin), hue: hues.hueOf(civ), pattern: gone ? 0 : hues.patternOf(civ), stars, brokeAway: origin === null, gone }
  }

  /* The kind of its home world, or null for a people that broke away; undefined while the page has not been told yet. */
  knownOrigin(civ: number): HomeKind | null | undefined {
    const known = this.origins.get(civ)
    if (known !== undefined) {
      return known
    }
    const found = this.findOrigin(civ)
    if (found !== undefined) {
      this.origins.set(civ, found)
    }
    return found
  }

  private findOrigin(civ: number): HomeKind | null | undefined {
    const { book, seed } = this.d
    const info = book.civs.get(civ)
    const from = info ?? book.epitaphs.get(civ)
    if (from === undefined) {
      return undefined
    }
    const underIce = info === undefined ? book.epitaphs.get(civ)?.ice === true : (info.flags & CIV_FLAG.ice) !== 0
    return from.parent >= 0 ? null : homeKindAt(seed, from.homeSys, from.slot, underIce)
  }
}
