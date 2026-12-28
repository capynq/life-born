import type { Load } from '../../hands/things/load'
import type { Cell } from '../../land/here'
import type { LandScene } from '../../land/landScene'
import { apart } from '../../village/lay/lie'
import { GROUND_CUE } from '../hints.constants'
import { nearestThing } from './about'

type Thing = Cell & { kind: Load }

/* The iron in sight that a part of hers wants: the nearest he can get to. */
export class Irons {
  /* No way leads to these, from where he was then and as the ground was. */
  private cut: Thing[] = []
  /* None ever led to these on this ground. */
  private readonly lost = new Set<Thing>()
  private from: Cell | null = null
  private turns = 0

  constructor(private readonly land: LandScene) {}

  get next(): Thing | null {
    const { pilot, floor } = this.land.afoot
    if (this.cut.length > 0 && (floor.turns !== this.turns || (this.from !== null && apart(this.from, pilot) > GROUND_CUE.anew))) {
      this.cut = []
    }
    return this.within(GROUND_CUE.sees, (k) => !this.cut.includes(k))
  }

  /* The nearest he would walk to rather than fly on with parts still hurt. */
  get reach(): Thing | null {
    return this.within(GROUND_CUE.reach, (k) => !this.lost.has(k))
  }

  /* The nearest on all this ground, in sight or not. */
  get far(): Thing | null {
    return this.within(Infinity, (k) => !this.lost.has(k))
  }

  private within(far: number, fits: (k: Thing) => boolean): Thing | null {
    const { land, land: { afoot: { pilot }, works: { hands } } } = this
    return hands.spots.open('iron').length === 0 ? null : nearestThing(land, pilot, far, (k) => k.kind === 'iron' && fits(k as Thing))
  }

  /* No way leads there: the next one, until the ground or his place on it is another. */
  passes(thing: Thing): void {
    const { pilot, floor } = this.land.afoot
    if (this.cut.length === 0) {
      this.from = { col: pilot.col, row: pilot.row }
      this.turns = floor.turns
    }
    this.lost.add(thing)
    this.cut.push(thing)
  }
}
