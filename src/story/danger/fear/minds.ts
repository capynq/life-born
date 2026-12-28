import type { Answerers } from '../../force/answerers'
import { Buckets } from '../../fire/buckets'
import type { Blaze, Fire } from '../../fire/fire'
import type { Bench } from '../../hands/bench'
import { Dread } from '../../suit/mask/dread'
import type { Person } from '../../village/folk/person'
import type { Hamlet } from '../../village/village'
import type { Regard } from '../regard'
import { Fears, isSame, type Fright } from './fears'
import { Indoors } from './indoors'

/* What a person has eyes for before all else, the worst first: a blow, a rock, a fire, and then him who did it or turned it away. */
export class Minds {
  readonly fears: Fears
  readonly dread: Dread
  private readonly buckets: Buckets
  private readonly indoors: Indoors

  constructor(bench: Bench, answerers: Answerers, private readonly fire: Fire, private readonly regard: Regard) {
    this.fears = new Fears(bench)
    this.dread = new Dread(bench)
    this.buckets = new Buckets(bench, answerers)
    this.indoors = new Indoors(bench)
  }

  clear(): void {
    this.fears.clear()
    this.dread.clear()
    this.buckets.clear()
    this.indoors.clear()
  }

  leads(dt: number, who: Person, { home, rock, fell }: Pick<Fright, 'rock' | 'fell'> & { home: Hamlet | null }): boolean {
    who.points = null
    who.down = false
    if (who.fallen > 0 && !who.hidden) {
      return false
    }
    const blaze = rock === null && (fell === null || fell.ago > 1.6) ? this.blazeBy(who) : undefined
    if (rock !== null || blaze !== undefined) {
      this.indoors.leaves(who)
    }
    if (blaze !== undefined) {
      return this.buckets.leads(dt, who, blaze) || this.fears.byFire(dt, who, blaze.hut)
    }
    if (rock === null && this.dread.scares(who)) {
      return this.indoors.leads(dt, who, true)
    }
    const { regard } = this
    const his = regard.home !== null && isSame(who.home.hamlet, regard.home)
    const about = regard.glad > 0 ? regard.home : home
    if (about !== null && this.fears.leads(dt, who, { home: about, rock, fell, glad: his ? regard.glad : 0 })) {
      return true
    }
    return this.indoors.leads(dt, who, his && regard.shut > 0)
  }

  private blazeBy(who: Person): Blaze | undefined {
    return this.fire.blazes.find((k) => k.out === null && isSame(k.home, who.home.hamlet))
  }
}
