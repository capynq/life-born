import { hash } from '../../base/math'
import { wayTo } from '../../beasts/herd/beast'
import { isSame } from '../../danger/fear/fears'
import { Indoors } from '../../danger/fear/indoors'
import type { Bench } from '../../hands/bench'
import type { Cell } from '../../land/here'
import type { Person } from '../../village/folk/person'
import { apart, offBy } from '../../village/lay/lie'
import type { Hamlet } from '../../village/village'
import { WATCH } from '../hunters.constants'

/* One who watches with a brand in his hand, and what he sees out there. */
export interface Guard {
  readonly who: Person
  readonly home: Hamlet
  /* Where he stands when all is quiet. */
  readonly side: number
  sees: Cell | null
}

/* A village by night: two of each stay out by the fire with a brand and drive off what comes near; the others go in, one after the other. */
export class Watch {
  guards: Guard[] = []
  private readonly indoors: Indoors
  private dark = 0
  private alarm = false

  constructor(private readonly bench: Bench) {
    this.indoors = new Indoors(bench)
  }

  clear(): void {
    this.passes()
    this.indoors.clear()
    this.dark = 0
  }

  /* Another ground, or this one made anew: whoever is seen from both stays in his house, and two are chosen again. */
  passes(): void {
    this.guards.forEach(({ who }) => (who.waves = false))
    this.guards = []
  }

  /* `prowls`: those that are out there; `alarm`: something worse is on, and everyone has other things to do. */
  step(folk: readonly Person[], homes: readonly Hamlet[], night: { readonly dark: number; readonly prowls: readonly Cell[]; readonly alarm: boolean }): void {
    const { dark, prowls, alarm } = night
    this.dark = dark
    this.alarm = alarm
    if (alarm) {
      folk.forEach((k) => this.indoors.leaves(k))
    }
    if (dark < WATCH.in[0] || alarm) {
      this.guards.forEach(({ who }) => (who.waves = false))
      this.guards = []
      return
    }
    if (this.guards.length === 0) {
      this.guards = homes.flatMap((home) => folk
        .filter((k) => !k.looks.child && k.role === null && !k.called && !k.hidden && k.fallen <= 0 && isSame(k.home.hamlet, home))
        .sort((a, b) => hash(a.id, 383) - hash(b.id, 383)).slice(0, WATCH.many)
        .map((who, n) => ({ who, home, side: n * Math.PI + hash(home.seed, 389) * 2, sees: null })))
    }
    for (const guard of this.guards) {
      guard.sees = prowls.filter((k) => apart(k, guard.home.hearth) < guard.home.reach + WATCH.sees).sort((a, b) => apart(a, guard.who) - apart(b, guard.who))[0] ?? null
    }
  }

  /* Where a brand burns now: he holds it up. */
  get brands(): Person[] {
    return this.guards.filter(({ who }) => !who.hidden && who.fallen <= 0).map((k) => k.who)
  }

  /* True while the night has this one. */
  minds(dt: number, who: Person): boolean {
    const guard = this.guards.find((k) => k.who === who)
    if (guard !== undefined) {
      return this.stands(dt, guard)
    }
    const late = WATCH.in[0] + hash(who.id, 397) * (WATCH.in[1] - WATCH.in[0])
    return this.indoors.leads(dt, who, !this.alarm && this.dark > late && !who.called)
  }

  private stands(dt: number, { who, home, side, sees }: Guard): boolean {
    if (who.fallen > 0 || who.called) {
      return false
    }
    const { here, ship } = this.bench
    const { hearth, reach } = home
    who.load = null
    who.does = 'stand'
    if (sees === null) {
      who.waves = false
      if (who.go(dt, offBy(hearth, Math.cos(side) * WATCH.stands, Math.sin(side) * WATCH.stands + 3), WATCH.walks, here, ship)) {
        who.lookAt(offBy(who, Math.cos(side) * 9, Math.sin(side) * 9))
      }
      return true
    }
    /* Between the fire and what is out there, and no farther than the last house. */
    const a = wayTo(hearth, sees)
    const far = Math.min(reach + WATCH.out, Math.max(WATCH.stands, apart(hearth, sees) - WATCH.near))
    if (who.go(dt, offBy(hearth, Math.cos(a + (side > Math.PI ? 0.2 : -0.2)) * far, Math.sin(a) * far), WATCH.walks, here, ship)) {
      who.lookAt(sees)
    }
    who.waves = apart(who, sees) < WATCH.waves * 2
    return true
  }
}
