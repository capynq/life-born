import { hash, mix } from '../../base/math'
import { wayTo, type Beast } from '../../beasts/herd/beast'
import type { Herd } from '../../beasts/herd/herd'
import { HABITS } from '../../beasts/herd/herd.constants'
import type { Cell } from '../../land/here'
import { apart, offBy } from '../../village/lay/lie'
import { PLUCK, RAID } from '../hunters.constants'
import type { Field, Hunt } from './field'
import type { Pack } from './pack'
import { sneaks, stares } from './sneak'

/* The herds they may go after: large enough to lose one, and none he rides with. */
export const raided = (herds: readonly Herd[], from: Cell): Herd[] => herds.filter((k) => k.leader === null && k.beasts.filter((q) => !q.young).length > RAID.least && !k.beasts.some((q) => q.tame) && apart(k.middle(), from) < RAID.reach)

/* The one that stands farthest off from the others. */
function strayOf(herd: Herd): Beast | null {
  const mid = herd.middle()
  return herd.beasts.filter((k) => !k.young && k.led === null).reduce<Beast | null>((best, k) => (best === null || apart(k, mid) > apart(best, mid) ? k : best), null)
}

/* They watch a herd for a while, then one rushes at the one that strayed. Most nights they go hungry. */
export class Raid implements Hunt {
  readonly of = 'herd'
  phase: 'comes' | 'watches' | 'creeps' | 'rushes' | 'eats' = 'comes'
  prey: Beast | null = null
  private s = 0
  private readonly waits: number
  private readonly wins: boolean

  /* `kills`: the world remembers it. */
  constructor(private readonly herd: Herd, seed: number, private readonly kills: (herd: Herd, who: Beast) => void) {
    this.waits = mix(...RAID.waits, hash(seed, 359))
    this.wins = hash(seed, 367) < RAID.wins
  }

  busy(): boolean {
    return false
  }

  private turns(phase: Raid['phase']): void {
    this.phase = phase
    this.s = 0
  }

  step(dt: number, field: Field, pack: Pack): boolean {
    const { herd } = this
    const all = pack.beasts.filter((k) => k.led === null && k !== pack.friend)
    if (all.length === 0) {
      return true
    }
    if (herd.beasts.length === 0 && this.phase !== 'eats') {
      return false
    }
    const [first] = all
    const { him } = field
    if (him !== null && this.phase !== 'comes' && all.some((k) => apart(k, him.at) < RAID.him)) {
      pack.pluck -= PLUCK.watch
      return false
    }
    this.s += dt
    for (const [n, who] of all.entries()) {
      if (who !== first || !this.leads(dt, who, field)) {
        this.waitsBy(dt, who, n, field)
      }
    }
    return this.s < (this.phase === 'eats' ? RAID.eats : this.phase === 'rushes' ? RAID.rush : RAID.most)
  }

  /* The others keep their distance, and look on. */
  private waitsBy(dt: number, who: Beast, n: number, field: Field): void {
    const about = this.phase === 'eats' && this.prey !== null ? this.prey : this.herd.middle()
    const r = this.phase === 'eats' ? 13 : RAID.far
    const a = wayTo(about, who) + (n === 0 ? 0 : n % 2 === 0 ? 0.3 : -0.3) * (this.phase === 'comes' ? 1 : 0)
    if (Math.abs(apart(who, about) - r) < 7) {
      stares(dt, who, field, about, 0.8)
    } else {
      sneaks(dt, who, field, offBy(about, Math.cos(a) * r, Math.sin(a) * r), HABITS[who.kind.plan].run * RAID.slinks, 0.4)
    }
  }

  /* What the first of them does. False: the same as the others. */
  private leads(dt: number, who: Beast, field: Field): boolean {
    const { herd, phase } = this
    const { run } = HABITS[who.kind.plan]
    if (phase === 'comes') {
      if (apart(who, herd.middle()) < RAID.far + 9) {
        this.turns('watches')
      }
      return false
    }
    if (phase === 'watches') {
      if (this.s > this.waits && !herd.runs) {
        this.prey = strayOf(herd)
        this.turns('creeps')
      }
      return false
    }
    const { prey } = this
    if (prey === null) {
      return false
    }
    if (phase === 'eats') {
      who.crouch = 0.3
      if (sneaks(dt, who, field, offBy(prey, prey.col > who.col ? -10 : 10, 1), run * 0.4, 0.3) < 4) {
        who.begin('graze', 1)
        who.bears = wayTo(who, prey)
        who.go(dt, 0, () => true)
      }
      return true
    }
    const far = apart(who, prey)
    if (phase === 'creeps') {
      sneaks(dt, who, field, prey, RAID.creeps, 1)
      if (far < RAID.from || herd.runs) {
        herd.scare(who)
        this.turns('rushes')
      }
      return true
    }
    sneaks(dt, who, field, prey, HABITS[prey.kind.plan].run * (this.wins ? RAID.faster : RAID.slower) + 6, 0)
    if (this.wins && far < RAID.catch && !prey.tame && prey.led === null) {
      this.kills(herd, prey)
      this.turns('eats')
    }
    return true
  }
}
