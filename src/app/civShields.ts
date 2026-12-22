import { CIV_FLAG } from '../features/civs/frame'
import { WORLD_ROW_UNDER } from '../features/worlds/frame'
import type { HueBook } from '../render/civHues'
import { STAGE } from '../systems/civ/config'
import { specFor } from '../systems/specMemo'
import { ChargeBook } from '../ui/shieldCharge'
import type { HomeKind } from '../ui/shieldCharges.constants'
import { shieldUrl } from '../ui/shieldImage'
import type { ShieldLook } from '../ui/shieldPixels'
import type { CivBook } from './civBook'
import { homeKindOf } from './homeKind'
import type { WorldRow } from './worldWatch'

export interface CivShieldsDeps {
  seed: number
  book: Pick<CivBook, 'civs' | 'epitaphs' | 'homeSysOf'>
  hues: Pick<HueBook, 'hueOf' | 'patternOf'>
}

/* The one place that knows what a people's shield looks like (LB-134): the list, cards, map tags, news, the watch strip and the look-back all ask here, so one people wears one shield everywhere. Where a people comes from (its home world's kind, or that it broke away) never changes, so it is kept once known: from its row in the civ table while it lives, and from its epitaph once it has ended, which carry the same facts. The home world records are asked only for a living people whose home star the page has not found. A gone people's cloth is plain, since its texture is handed out with its hue and neither is kept. */
export class CivShields {
  private readonly charges: ChargeBook
  private readonly origins = new Map<number, HomeKind | null>()
  private rows: () => readonly WorldRow[] = () => []

  constructor(private readonly d: CivShieldsDeps) {
    this.charges = new ChargeBook(d.seed)
  }

  /* The world records, once the home world views exist. */
  setWorlds(rows: () => readonly WorldRow[]): void {
    this.rows = rows
  }

  urlOf(civ: number, gone: boolean, large: boolean): string {
    return shieldUrl(this.lookOf(civ, gone), large)
  }

  lookOf(civ: number, gone: boolean): ShieldLook {
    const { book, hues } = this.d
    const origin = this.originOf(civ)
    const info = book.civs.get(civ)
    const stars = info !== undefined ? info.stage === STAGE.starfaring : (book.epitaphs.get(civ)?.stars ?? false)
    return { home: origin ?? 'land', charge: this.charges.of(civ, origin), hue: hues.hueOf(civ), pattern: gone ? 0 : hues.patternOf(civ), stars, brokeAway: origin === null, gone }
  }

  /* The kind of its home world, or null for a people that broke away. */
  private originOf(civ: number): HomeKind | null {
    const known = this.origins.get(civ)
    if (known !== undefined) {
      return known
    }
    const found = this.findOrigin(civ)
    if (found !== undefined) {
      this.origins.set(civ, found)
    }
    return found === undefined ? 'land' : found
  }

  /* Undefined while the page has not been told yet. */
  private findOrigin(civ: number): HomeKind | null | undefined {
    const { book } = this.d
    const info = book.civs.get(civ)
    if (info === undefined) {
      const epitaph = book.epitaphs.get(civ)
      if (epitaph === undefined) {
        return undefined
      }
      return epitaph.parent >= 0 ? null : this.kindOf(epitaph.homeSys, epitaph.slot, epitaph.ice)
    }
    if (info.parent >= 0) {
      return null
    }
    const sys = book.homeSysOf(info)
    if (sys >= 0) {
      return this.kindOf(sys, info.slot, (info.flags & CIV_FLAG.ice) !== 0)
    }
    const row = this.rows().find((r) => r.civ === civ)
    return row === undefined ? undefined : this.kindOf(row.sysId, row.slot, (row.bits & WORLD_ROW_UNDER) !== 0)
  }

  private kindOf(sysId: number, slot: number, underIce: boolean): HomeKind | undefined {
    const planet = specFor(this.d.seed, sysId).planets.find((p) => p.index === slot)
    return planet === undefined ? undefined : homeKindOf(planet, underIce)
  }
}
