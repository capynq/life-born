import { isSame } from '../../danger/fear/fears'
import type { Bench } from '../../hands/bench'
import type { Person } from '../../village/folk/person'
import { apart } from '../../village/lay/lie'
import type { Hamlet } from '../../village/village'
import { DREAD } from './mask.constants'

/* The village that sees two yellow eyes come toward it. It is over as soon as he goes on or has a face again. */
export class Dread {
  home: Hamlet | null = null

  constructor(private readonly bench: Bench) {}

  clear(): void {
    this.home = null
    const { suit } = this.bench.pilot
    if (suit !== null) {
      suit.feared = false
    }
  }

  step(onFoot: boolean): void {
    const { here: { ground }, pilot } = this.bench
    const { suit } = pilot
    if (suit === null) {
      return
    }
    const masked = onFoot && suit.wears('mask')
    const { home } = this
    const sees = (k: Hamlet): boolean => apart(k.hearth, pilot) < k.reach + (home !== null && isSame(home, k) ? DREAD.to : DREAD.from)
    this.home = masked ? ((ground?.hamlets ?? []).find(sees) ?? null) : null
    suit.feared = this.home !== null
  }

  scares(who: Person): boolean {
    return this.home !== null && isSame(who.home.hamlet, this.home)
  }
}
