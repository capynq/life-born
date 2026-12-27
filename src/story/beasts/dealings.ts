import type { Input } from '../flight/input'
import type { By } from '../force/force'
import type { Works } from '../hands/works'
import type { Afoot } from '../land/afoot'
import type { Cell } from '../land/here'
import type { Will } from '../land/will'
import { apart } from '../village/lay/lie'
import type { Beasts } from './beasts'
import { Riding } from './ride/riding'
import { BeastAnswers } from './tools/answers'
import { Feeding } from './tools/feeding'
import { Friends } from './tools/friends'
import { grows } from './tools/gourds'
import { Kept } from './tools/kept'
import { Ropes } from './tools/rope'
import { FELT, GOURDS } from './tools/tools.constants'

const NONE: ReadonlySet<number> = new Set()

/* All that goes on between him and the beasts. `year`: the one it is there; `minds`: a village that lived by the herd holds it against him. */
export class Dealings {
  readonly riding: Riding
  readonly ropes: Ropes
  private readonly kept: Kept
  private readonly feeding: Feeding
  private readonly friends: Friends

  constructor(private readonly beasts: Beasts, private readonly works: Works, afoot: Afoot, private readonly year: () => number, minds: (hearth: Cell, by: By) => void) {
    const { bench, hands: { loose, answerers } } = works
    this.kept = new Kept(bench)
    this.feeding = new Feeding(bench, loose, beasts, this.kept)
    this.friends = new Friends(beasts)
    this.ropes = new Ropes(beasts, this.feeding, loose)
    this.riding = new Riding(beasts, works, afoot)
    answerers.add(new BeastAnswers(bench.here, beasts, this.kept, loose, (at, by) => {
      const near = works.homes.filter((k) => apart(k.hearth, at) < FELT.minded).sort((a, b) => apart(a.hearth, at) - apart(b.hearth, at))
      if (near.length > 0 && by !== 'world') {
        minds(near[0].hearth, by)
      }
    }))
  }

  /* The ground remembers them. */
  settles(): void {
    this.kept.recalls(this.beasts.herds)
    this.fruits(this.ripens())
  }

  /* She has flown on: the fruit grows where it grew. */
  crossed(): void {
    this.fruits(this.ripens())
  }

  /* The spots by whose herds it last grew so long ago that what was taken is back. */
  private ripens(): ReadonlySet<number> {
    const { finds, yard: { key } } = this.works.bench
    const spots = key === null ? [] : [...new Set(this.beasts.herds.map((k) => k.spot))]
    return new Set(spots.filter((spot) => key !== null && finds.ripens({ ...key, spot }, this.year(), GOURDS.ripens)))
  }

  private fruits(ripe: ReadonlySet<number>): void {
    const { beasts, kept, works: { bench, hands: { held, left } } } = this
    grows(bench, beasts, kept, { ripe, isKept: (id) => id === held.item?.id || left.has(id) })
  }

  leave(): void {
    this.riding.leave()
    this.ropes.clear()
  }

  /* True while he rides: then the keys are the beast's. */
  rides(will: Will, input: Input): boolean {
    return this.riding.step(will, input)
  }

  /* After the beasts have moved. `asleep`: the years run, and what they bring is there when he wakes. */
  step(dt: number, asleep = false): void {
    this.riding.sits(dt)
    const { came } = this.beasts
    if (came.length > 0) {
      this.kept.recalls(came.splice(0))
      this.crossed()
    }
    if (this.beasts.herds.length > 0) {
      const ripe = asleep ? NONE : this.ripens()
      if (ripe.size > 0) {
        this.fruits(ripe)
      }
      this.feeding.step(dt)
      this.friends.step()
    }
  }
}
