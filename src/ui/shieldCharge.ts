import { hash32 } from '../sim/rng'
import { CHARGE_BOOK, EVERY_CHARGE, type Charge, type HomeKind } from './shieldCharges.constants'

const SALT = 0x656d626c

/* A book's charges in the order this universe hands them out (a seeded shuffle). */
function dealt(seed: number, book: string, charges: readonly Charge[]): readonly Charge[] {
  const out = [...charges]
  let h = hash32(seed, SALT)
  for (const ch of book) {
    h = hash32(h, ch.charCodeAt(0))
  }
  for (let i = out.length - 1; i > 0; i--) {
    h = hash32(h, i)
    const j = h % (i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/* One maker of charges for a universe. A people's charge comes from the seed, its id and the kind of its birth world (null for a people that broke away), and from nothing else, so it never changes and a save brings it back. Ids are handed out in order and taken round the book in turn: two peoples of one kind share a charge only when their ids are a whole number of books apart, so the peoples of one age, who are the ones seen together, seldom do. */
export class ChargeBook {
  private readonly dealt = new Map<HomeKind | null, readonly Charge[]>()

  constructor(private readonly seed: number) {}

  of(civ: number, home: HomeKind | null): Charge {
    let deck = this.dealt.get(home)
    if (deck === undefined) {
      deck = home === null ? dealt(this.seed, 'any', EVERY_CHARGE) : dealt(this.seed, home, CHARGE_BOOK[home])
      this.dealt.set(home, deck)
    }
    return deck[civ % deck.length]
  }
}
