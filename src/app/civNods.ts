import { CIV_EPITAPH_COLUMNS, CIV_FLAG, CIV_ROW_COLUMNS } from '../features/civs/frame'
import { hash32 } from '../sim/rng'
import { traitsOf } from '../systems/civ/draws'
import type { HomeKind } from '../ui/shieldCharges.constants'
import type { NodKey } from '../ui/nodText'
import type { FrameData } from '../worker/protocol'
import { BOLD_LEAN, NOD_DECK, type NodClass } from './civNods.constants'
import { homeKindAt } from './homeKind'

/* What a people is born with and keeps: its civ table row and, once it has ended, its epitaph say the same. */
export interface CivOrigin {
  parent: number
  homeSys: number
  slot: number
  born: number
  ice: boolean
}

type Tables = Pick<FrameData, 'civRows' | 'civEpitaphs'>

/* Which peoples are nods to classic science fiction (LB-134, words in ui/nodText.ts). Every people falls into one class by how it began (NodClass), and its rank in the class is how many before it did too. Ranks never move when later peoples appear, and a deck hands each nod out once, so the answer for a people is the same for its whole life, after its end and after a reload, and no universe has a nod twice.

   The facts are read from the newest frame at the moment an unknown people is asked for, not from the civ book: the events of a frame are told before the book reads it, and a people must be named rightly in the news of its own founding. Every people there ever was is a row or an epitaph, and ids run without a gap. Should a people be asked for before any frame shows it, it stays an ordinary people until the page is opened again, so a name never changes under the player (`missed` lists them; there should be none). */
export class CivNods {
  private readonly nods: (NodKey | null)[] = []
  private readonly ranks = new Map<NodClass, number>()
  private readonly homes = new Set<string>()
  private read: Tables['civRows'] | null = null
  readonly missed = new Set<number>()

  constructor(
    private readonly seed: number,
    private readonly latest: () => Tables | null,
  ) {}

  nodOf(civ: number): NodKey | null {
    if (civ < 0) {
      return null
    }
    if (civ >= this.nods.length) {
      this.learn()
    }
    if (civ >= this.nods.length) {
      this.missed.add(civ)
    }
    return this.missed.has(civ) ? null : this.nods[civ]
  }

  /* Every nod so far, by id. */
  all(): { civ: number; nod: NodKey }[] {
    this.learn()
    return this.nods.flatMap((_, civ) => {
      const nod = this.nodOf(civ)
      return nod === null ? [] : [{ civ, nod }]
    })
  }

  private learn(): void {
    const tables = this.latest()
    if (tables === null || tables.civRows === this.read) {
      return
    }
    this.read = tables.civRows
    const origins = originsOf(tables, this.nods.length)
    for (let origin = origins.get(this.nods.length); origin !== undefined; origin = origins.get(this.nods.length)) {
      this.nods.push(this.deal(this.nods.length, origin))
    }
  }

  private deal(civ: number, origin: CivOrigin): NodKey | null {
    const cls = this.classOf(civ, origin)
    const rank = this.ranks.get(cls) ?? 0
    this.ranks.set(cls, rank + 1)
    return nodAt(this.seed, cls, rank)
  }

  private classOf(civ: number, origin: CivOrigin): NodClass {
    const { drive, caution } = traitsOf(this.seed, civ, origin.born)
    const bold = drive - caution > BOLD_LEAN
    if (origin.parent >= 0) {
      return bold ? 'brokeBold' : 'brokeRest'
    }
    const home = `${origin.homeSys}:${origin.slot}`
    if (this.homes.has(home)) {
      return 'second'
    }
    this.homes.add(home)
    return classOfHome(homeKindAt(this.seed, origin.homeSys, origin.slot, origin.ice), bold)
  }
}

function classOfHome(home: HomeKind, bold: boolean): NodClass {
  if (home === 'desert') {
    return bold ? 'desertBold' : 'desertRest'
  }
  if (home === 'ice') {
    return bold ? 'iceBold' : 'iceRest'
  }
  return bold ? 'bold' : home
}

/* The nod the people of this rank in its class is, or null: the class's nods in this universe's order, one somewhere in each run of `gap` ranks. */
export function nodAt(seed: number, cls: NodClass, rank: number): NodKey | null {
  const { gap, nods } = NOD_DECK[cls]
  const turn = Math.floor(rank / gap)
  if (turn >= nods.length) {
    return null
  }
  let h = seed
  for (const ch of cls) {
    h = hash32(h, ch.charCodeAt(0))
  }
  if (rank % gap !== hash32(h, turn) % gap) {
    return null
  }
  const deck = [...nods]
  for (let i = deck.length - 1; i > 0; i--) {
    const j = hash32(h, i + 99) % (i + 1)
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck[turn]
}

/* The origins the tables hold of the peoples from id `from` on. */
function originsOf(tables: Tables, from: number): Map<number, CivOrigin> {
  const out = new Map<number, CivOrigin>()
  const { civRows: rows, civEpitaphs: ended } = tables
  for (let o = 0; o + CIV_ROW_COLUMNS <= rows.length; o += CIV_ROW_COLUMNS) {
    if (rows[o] >= from) {
      out.set(rows[o], { parent: rows[o + 1], slot: rows[o + 3], born: rows[o + 8], ice: (rows[o + 12] & CIV_FLAG.ice) !== 0, homeSys: rows[o + 25] })
    }
  }
  for (let o = 0; o + CIV_EPITAPH_COLUMNS <= ended.length; o += CIV_EPITAPH_COLUMNS) {
    if (ended[o] >= from) {
      out.set(ended[o], { parent: ended[o + 6], slot: ended[o + 7], born: ended[o + 2], ice: ended[o + 8] === 1, homeSys: ended[o + 1] })
    }
  }
  return out
}
