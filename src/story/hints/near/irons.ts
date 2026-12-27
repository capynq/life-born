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
  private from: Cell | null = null
  private turns = 0

  constructor(private readonly land: LandScene) {}

  get next(): Thing | null {
    const { afoot: { pilot, floor }, works: { hands } } = this.land
    if (this.cut.length > 0 && (floor.turns !== this.turns || (this.from !== null && apart(this.from, pilot) > GROUND_CUE.anew))) {
      this.cut = []
    }
    return hands.spots.open('iron').length === 0 ? null : nearestThing(this.land, pilot, GROUND_CUE.sees, (k) => k.kind === 'iron' && !this.cut.includes(k))
  }

  /* No way leads there: the next one, until the ground or his place on it is another. */
  passes(thing: Thing): void {
    const { pilot, floor } = this.land.afoot
    if (this.cut.length === 0) {
      this.from = { col: pilot.col, row: pilot.row }
      this.turns = floor.turns
    }
    this.cut.push(thing)
  }
}
