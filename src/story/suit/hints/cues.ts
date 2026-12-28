import type { Act, Cue } from '../../hints/cue'
import type { Placing } from '../../hints/placing'
import type { LandScene } from '../../land/landScene'
import { apart } from '../../village/lay/lie'
import { AsOne } from '../mask/asOne'
import { canSail } from '../cloak/sail'
import { lands } from '../cloak/second'
import { AT_HIM, SAILS_ON, UNMASKS } from './hints.constants'

/* Those who hunt come up to him, smell at him or doubt him: nothing else is told then, and he thinks of nothing else. */
export const atHim = ({ hunters: { hunt, beasts }, afoot: { pilot } }: LandScene): boolean => hunt instanceof AsOne && hunt.asks && beasts.some((k) => apart(k, pilot) < AT_HIM)

/* What is told of the mask and the cloak: only the keys nobody finds by himself. */
export class SuitCues {
  /* He wore the mask at the last look, and has sailed in this leap. */
  private wore = false
  private sailed = false
  /* Seconds the key was there the first time, and that one of them flees from him. */
  private first = 0
  private flees = 0

  constructor(private readonly land: LandScene, private readonly at: Placing, private readonly did: (act: Act) => void) {}

  step(dt: number): void {
    const { phase, afoot: { pilot }, works: { hands } } = this.land
    const { suit } = hands.gear
    const wears = suit.wears('mask')
    if (this.wore && !wears && phase === 'foot') {
      this.did('unmask')
    }
    this.wore = wears
    if (pilot.aloft && suit.spread && !this.sailed) {
      this.did('sail')
    }
    this.sailed = pilot.aloft && (this.sailed || suit.spread)
    this.flees = suit.feared ? this.flees + dt : 0
    this.first += this.unmasks && this.isFirst ? dt : 0
  }

  private times(act: Act): number {
    return this.land.ports.finds.lore.times(act)
  }

  private get isFirst(): boolean {
    return this.times('unmask') === 0 && this.first < UNMASKS.first
  }

  /* E would take the mask off him now, and nothing else. */
  private get unmasks(): boolean {
    const { phase, afoot: { pilot }, works: { hands } } = this.land
    const free = phase === 'foot' && !pilot.aloft && !pilot.sits && pilot.climb === 0 && !hands.busy && hands.ringed === null && hands.held.item === null
    return free && hands.gear.suit.wears('mask') && hands.gear.suit.tells === null
  }

  private get key(): Cue {
    return { ...this.at.overHim('unmask'), still: true }
  }

  /* A tap was too short: so it is done. */
  get held(): Cue | null {
    return this.unmasks ? this.key : null
  }

  /* In the air what the second press does; and nothing at all is told while they are at him. Null: whatever else there is may be told. */
  get alone(): Cue[] | null {
    const { afoot: { pilot }, works: { hands: { gear: { suit } } } } = this.land
    if (!pilot.aloft) {
      return atHim(this.land) ? [] : null
    }
    if (!canSail(pilot) || suit.spread || pilot.lift > SAILS_ON.from || lands(pilot) || this.times('sail') >= SAILS_ON.knows) {
      return null
    }
    const cue = this.at.overHim('sail')
    return [{ ...cue, y: cue.y - pilot.climb, still: true, need: 'now' }]
  }

  cues(): Cue[] {
    return [...this.offs(), ...this.sails()]
  }

  private offs(): Cue[] {
    const { suit } = this.land.works.hands.gear
    if (!this.unmasks) {
      return []
    }
    if (suit.feared) {
      const knows = this.times('unmask') > UNMASKS.knows
      return knows && this.flees > UNMASKS.again ? [] : [{ ...this.key, need: 'now' }]
    }
    return this.isFirst ? [this.key] : []
  }

  /* On the ground, as he has just put it on, and later as a step of the road. */
  private sails(): Cue[] {
    const { afoot: { pilot, springs }, works } = this.land
    const { suit } = works.hands.gear
    if (pilot.goal !== null || works.hands.busy || !canSail(pilot) || !springs.may(works) || this.times('sail') > 0) {
      return []
    }
    return [{ ...this.at.overHim('sail'), need: suit.fresh('cloak', SAILS_ON.soon) ? 'soon' : undefined }]
  }
}
