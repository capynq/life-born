import { hash } from '../../base/math'
import { Beast } from '../../beasts/herd/beast'
import type { Threat } from '../../beasts/herd/fright'
import { moved } from '../../rod/moved'
import type { Cell } from '../../land/here'
import { offBy } from '../../village/lay/lie'
import { DEN, FED, PLUCK, RAID } from '../hunters.constants'
import type { Kin } from '../kin'

/* Asleep or awake by the den; out after something; on the way back; content with what he gave them; and one that goes with him. */
export type Mood = 'den' | 'hunt' | 'home'

/* Those of one den: how much pluck they have left, how many nights they stay in, and how often he fed them. */
export class Pack {
  readonly beasts: Beast[]
  mood: Mood = 'den'
  pluck: number = PLUCK.all
  rests = 0
  fed = 0
  /* The night they last ate of his, by its number. */
  ate = -1
  /* The night they saw who is under the mask. */
  seen = -1
  /* Seconds of this night for which they have made up their mind already, by its number. */
  night = 0
  /* The way each of its feet left on the ground, newest last. */
  readonly prints: { readonly at: Cell; readonly yaw: number; s: number }[] = []

  constructor(readonly kin: Kin, readonly den: Cell, readonly seed: number, readonly spot: number) {
    this.beasts = Array.from({ length: kin.many }, (_, id) => new Beast(kin.kind, id, this.slot(id), null, seed * 64 + id + 7))
    for (const who of this.beasts) {
      who.begin('lie', 1e9)
      who.pose.lies = 1
    }
  }

  /* Its place before the den. */
  slot(id: number): Cell {
    return offBy(this.den, (id - (this.kin.many - 1) / 2) * DEN.beside + (hash(this.seed + id, 347) - 0.5) * 5, DEN.r + (id % 2) * 5)
  }

  /* The first of them knows him. */
  get friend(): Beast | null {
    return this.fed >= FED.needs ? this.beasts[0] : null
  }

  knows(fed: number): void {
    this.fed = Math.min(FED.needs, fed)
    if (this.friend !== null) {
      this.friend.fed = this.friend.needs
    }
  }

  /* What a herd sees in them: nothing while they lie by the den. */
  threats(): Threat[] {
    return this.mood !== 'hunt' ? [] : this.beasts.filter((k) => !k.down && k !== this.friend).map((k) => ({ at: k, speed: 10, much: RAID.much, foe: true as const }))
  }

  carry(by: Cell): void {
    const all = new Set<Cell>([this.den, ...this.beasts, ...this.prints.map((k) => k.at)])
    all.forEach((k) => moved(k, by))
    for (const who of this.beasts) {
      who.heeds = null
      who.goal = null
      who.bears = null
    }
  }
}
