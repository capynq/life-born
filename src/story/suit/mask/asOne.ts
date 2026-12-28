import { TAU, turnTo } from '../../base/math'
import { wayTo, type Beast } from '../../beasts/herd/beast'
import { HABITS } from '../../beasts/herd/herd.constants'
import type { Field, Him, Hunt } from '../../hunters/ways/field'
import type { Pack } from '../../hunters/ways/pack'
import { backs, sneaks, stares } from '../../hunters/ways/sneak'
import { apart, offBy } from '../../village/lay/lie'
import { HUNGER, KIN, TURNS } from './mask.constants'

/* What gives him away: a fire in his hand, his haste, a blow, their hunger, and his bare face. */
export type Slip = 'fire' | 'haste' | 'blow' | 'hunger' | 'bare'

/* They take him for one of theirs: they come, smell at him, and go beside him till he gives himself away. Then they halt and stare, and for a breath he can still make it good. */
export class AsOne implements Hunt {
  readonly of = 'him'
  is: 'comes' | 'sniffs' | 'beside' = 'comes'
  turns: { readonly why: Slip; s: number } | null = null
  /* They know now who he is. */
  over = false
  hunger = 0
  private s = 0
  private hastes = 0
  private stays = 0
  private lost = 0
  private struck = false
  private way: number | null = null

  /* They come up to him, smell at him or doubt him. */
  get asks(): boolean {
    return this.is !== 'beside' || this.turns !== null
  }

  busy(): boolean {
    return false
  }

  /* He has struck one of them. */
  strikes(): void {
    this.struck = true
  }

  /* One of them ate of his: none is hungry any more this night. */
  feeds(): void {
    this.hunger = -Infinity
  }

  /* How far they are from falling on him, 0 to 1. */
  get share(): number {
    return this.turns === null ? 0 : Math.min(1, this.turns.s / TURNS.s)
  }

  step(dt: number, field: Field, pack: Pack): boolean {
    const { him } = field
    const all = pack.beasts.filter((k) => k.led === null && k !== pack.friend)
    this.lost = him === null ? this.lost + dt : 0
    if (him === null) {
      all.forEach((k) => stares(dt, k, field, null, 0))
      return this.lost < TURNS.lost
    }
    this.s += dt
    this.feels(dt, him)
    if (this.turns !== null) {
      this.turned(dt, him)
      all.forEach((k) => this.doubts(dt, k, field, him))
      return !this.over
    }
    if (this.is === 'beside') {
      this.beside(dt, field, him, all)
    } else {
      this.sniffs(dt, field, him, all)
    }
    return true
  }

  /* While they smell at him he may not run off; later only a leap startles them. */
  private feels(dt: number, { at, speed }: Him): void {
    const hastes = this.is === 'sniffs' ? speed > KIN.hurries : this.is === 'beside' && at.aloft
    this.hastes = hastes ? this.hastes + (at.aloft ? KIN.flees : dt) : 0
    this.hunger += this.is === 'beside' ? dt : 0
  }

  private slip({ at, torch }: Him): Slip | null {
    if (this.struck) {
      return 'blow'
    }
    if (at.suit?.wears('mask') !== true) {
      return 'bare'
    }
    if (torch) {
      return 'fire'
    }
    if (this.hastes >= KIN.flees) {
      return 'haste'
    }
    return this.hunger > HUNGER.turns ? 'hunger' : null
  }

  /* Whether they still hold it against him; from haste he has to come to rest. */
  private turned(dt: number, him: Him): void {
    const { turns } = this
    if (turns === null) {
      return
    }
    turns.s += dt
    const holds = turns.why === 'haste' ? him.speed > KIN.still || him.at.aloft : this.slip(him) !== null
    if (!holds && turns.s > TURNS.eases) {
      this.turns = null
      this.hastes = 0
    } else if (turns.s >= TURNS.s) {
      this.over = true
    }
  }

  /* A step back from him, their hair up and their ears laid back; then lower and lower, ready to spring. */
  private doubts(dt: number, who: Beast, field: Field, him: Him): void {
    who.bristles = TURNS.bristles
    if (this.turns !== null && this.turns.s < TURNS.backs) {
      backs(dt, who, field, him.at, TURNS.pace)
    } else {
      stares(dt, who, field, him.at, 0.25 + 0.7 * this.share, true)
    }
  }

  private gives(him: Him): boolean {
    const why = this.slip(him)
    if (why !== null) {
      this.turns = { why, s: 0 }
    }
    return why !== null
  }

  /* On a ring round him, their heads to him; it turns, so that each has him from every side. */
  private sniffs(dt: number, field: Field, him: Him, all: readonly Beast[]): void {
    const near = all.some((k) => apart(k, him.at) < KIN.near + 6)
    if (this.is === 'comes' && near) {
      this.is = 'sniffs'
      this.s = 0
      this.way = all.length === 0 ? 0 : wayTo(him.at, all[0])
    }
    if (near && this.gives(him)) {
      return
    }
    const turn = this.is === 'sniffs' ? this.s * KIN.turns : 0
    for (const [n, who] of all.entries()) {
      const { walk, run } = HABITS[who.kind.plan]
      const a = this.is === 'sniffs' ? (this.way ?? 0) + turn + (n / all.length) * TAU : wayTo(him.at, who)
      const to = offBy(him.at, Math.cos(a) * KIN.near, Math.sin(a) * KIN.near)
      const far = apart(who, to)
      if (far > 5) {
        sneaks(dt, who, field, to, Math.min(run * 0.8, Math.max(walk * 1.4, him.speed + far * 0.5)), 0.25)
        who.heeds = him.at
      } else {
        stares(dt, who, field, him.at, 0.35, true)
      }
    }
    if (this.is === 'sniffs' && this.s > KIN.sniffs) {
      this.is = 'beside'
      this.stays = 0
    }
  }

  /* To the left and the right of him, a little behind; where he stays they lie down about him, and the hungry come and beg. */
  private beside(dt: number, field: Field, him: Him, all: readonly Beast[]): void {
    if (this.gives(him)) {
      return
    }
    const { look } = him.at
    this.way = (this.way ?? look) + turnTo(this.way ?? look, look) * Math.min(1, dt * KIN.eases)
    this.stays = him.speed > KIN.still ? 0 : this.stays + dt
    const begs = this.hunger > HUNGER.begs
    for (const [n, who] of all.entries()) {
      const { walk, run } = HABITS[who.kind.plan]
      const a = this.way + (n % 2 === 0 ? 1 : -1) * (begs ? 0.5 : KIN.aside)
      const r = begs ? KIN.near : KIN.beside + (n >> 1) * KIN.more
      const to = offBy(him.at, Math.cos(a) * r, Math.sin(a) * r)
      const far = apart(who, to)
      if (far > (who.does === 'walk' ? KIN.stops : KIN.starts)) {
        sneaks(dt, who, field, to, Math.min(run, Math.max(walk, him.speed + far * 0.8)), 0)
        who.heeds = null
      } else if (begs) {
        stares(dt, who, field, him.at, 0.3, true)
      } else {
        this.rests(dt, who)
      }
    }
  }

  private rests(dt: number, who: Beast): void {
    const does = this.stays > KIN.rests ? 'lie' : 'look'
    who.crouch = 0
    who.heeds = null
    if (who.does !== does) {
      who.begin(does, 1e9)
    }
    who.go(dt, 0, () => true)
  }
}

/* Whether those near him come to him so, whatever else they were about; not in the night they saw through him, nor once they were driven off. */
export function joins(hunt: Hunt | null, { him }: Field, pack: Pack, nights: number): boolean {
  const beaten = pack.night === nights && pack.pluck <= 0
  const alone = pack.friend !== null && pack.beasts.length === 1
  return him !== null && pack.beasts.some((k) => apart(k, him.at) < KIN.sees) && him.at.suit?.wears('mask') === true && !(hunt instanceof AsOne) && !pack.beasts.some((k) => hunt?.busy(k) === true) && !beaten && !alone && pack.seen !== nights
}
