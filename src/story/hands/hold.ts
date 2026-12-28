import { LADDER } from '../land/land.constants'
import { isLimb, isPiece, limbOf } from '../grow/grown'
import { seenAt, type Bench } from './bench'
import { GIVES, GREW, PLATE, TORCH } from './hands.constants'
import type { Goal, HullSpots } from './hullSpots'
import { GLAD, SPARKS, WATERY } from './things/inks.constants'
import { isBall, NO_ID, type Item, type Load } from './things/load'
import type { Loose } from './things/loose'
import { isGarb } from '../suit/suit.constants'
import { Seam } from './weld/seam'

/* What is brought to her goes in here and comes out again: into her tanks, into her hold, or on her as her own. */
export class Hold {
  /* How bright the hatch answers when something went in. */
  glad = 0

  constructor(private readonly bench: Bench, private readonly spots: HullSpots, private readonly loose: Loose) {}

  step(dt: number): void {
    this.glad = Math.max(0, this.glad - dt * 0.9)
  }

  /* It has come to where it belongs: on her, open yet, or into her. */
  arrive(item: Item, to: Goal): void {
    this.loose.cheer(this.spots.at(to), this.bench.ship.row + 14, 9, 26, isBall(item.kind) ? WATERY[0] : GLAD)
    if (to !== 'hatch' && this.spots.wants(to)) {
      this.spots.seams.push(new Seam(to, item))
    } else {
      this.keep(item)
    }
  }

  keep({ kind, shape }: Item): void {
    const { needs } = this.bench
    this.glad = 1
    if (kind === 'iron' || isPiece(kind)) {
      this.lay(kind, shape)
    } else if (kind !== 'hoops' && kind !== 'glove' && kind !== 'line' && kind !== 'rod' && !isGarb(kind)) {
      needs.give(GIVES[kind])
    }
  }

  /* It lies in her hold until there is a place for it. */
  private lay(kind: Load, shape: number): void {
    const { hold, grown } = this.bench.needs
    if (kind === 'iron') {
      hold.push(shape)
    } else if (isPiece(kind)) {
      grown.pieces.push(kind)
    }
  }

  /* An open seam is given up, and what was in it lies in the hold again. */
  undo({ left, item }: Seam): void {
    if (left > 0) {
      this.lay(item.kind, item.shape)
    }
  }

  /* What she carried comes out with him, as much of it as she needs. */
  unload(): void {
    const { needs, yard } = this.bench
    const lying = yard.things.filter((k) => k.out === true && k.kind === 'iron').length
    const plates = needs.hold.splice(0, Math.max(0, this.spots.wanting.length - lying)).map((shape): Item => ({ kind: 'iron', shape, id: NO_ID }))
    this.hand([...plates, ...this.ripe()])
  }

  /* A piece she can grow with now is handed out to him where he stands. */
  offer(): void {
    this.hand(this.ripe())
  }

  private ripe(): Item[] {
    const { pieces } = this.bench.needs.grown
    const out = pieces.filter((k) => this.spots.wants(limbOf(k)))
    out.forEach((k) => pieces.splice(pieces.indexOf(k), 1))
    return out.map((kind) => ({ kind, shape: 0, id: NO_ID }))
  }

  private hand(items: readonly Item[]): void {
    const { ship } = this.bench
    items.forEach((item, k) => {
      const side = k % 2 === 1 ? 1 : -1
      this.loose.toss(item, { col: ship.col + side * 4, row: ship.row + LADDER.row + 5 }, { z: 9, vc: side * (26 + 9 * k), vr: 12 + 5 * k, vz: 30 }, { out: true })
    })
  }

  /* What came out and was not used goes back in, and all that is hers wherever he let it fall. */
  gather(): void {
    for (const k of this.bench.yard.things.filter((q) => q.id === NO_ID && q.given !== true && (!isBall(q.kind) || q.laid !== true || !this.bench.folk.among(q)))) {
      this.loose.drop(k)
      this.loose.send(k, k.col, seenAt(this.bench.here, k), 'hatch')
    }
  }

  /* A seam is closed: what was broken is better, and what was not there has grown. */
  closed({ part, cut, end }: Seam): void {
    const { needs, ship, finds } = this.bench
    const at = this.spots.at(part)
    const row = ship.row + 14
    if (isLimb(part)) {
      needs.grown.grow(part)
      this.loose.cheer(at, row, GREW.ring, GREW.wide, GLAD)
    } else {
      needs.mend(part, PLATE.mends, PLATE.whole)
      finds.lore.knobs.add({ part, shape: cut, at: end })
    }
    this.loose.cheer(at, row, TORCH.ring, 46, SPARKS[0])
  }
}
