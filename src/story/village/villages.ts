import type { Screen } from '../base/screen'
import type { Ground } from '../land/ground/ground'
import type { Dream } from '../land/aboard/dream'
import type { Cell, Here, Standing } from '../land/here'
import type { Lands } from '../land/lands'
import type { Tracks } from '../land/view/tracks'
import { FIRE } from './folk/folk.constants'
import { Fires } from './folk/fires'
import type { Puffs } from '../land/craft/puffs'
import { Sparks } from './roles/sparks'
import type { Guests } from './folk/day/day'
import { Folk } from './folk/folk'
import { Afar } from './afar'
import { asideOf } from './homes'
import { Rising } from './rising'
import type { Hamlet } from './village'

/* All that lives in the villages of the ground she stands on. */
export class Villages {
  readonly folk: Folk
  readonly rising: Rising
  readonly afar: Afar
  private readonly fires: Fires
  private slept = false
  /* Years ran that they have not lived yet. */
  private owed = false
  /* How fast fire and smoke go. */
  private readonly pace: number

  constructor(private readonly here: Here, tracks: Tracks, private readonly lands: Lands, rest: () => void, { calm = false, puffs = null }: { calm?: boolean; puffs?: Pick<Puffs, 'add'> | null } = {}) {
    this.pace = calm ? FIRE.still : 1
    this.folk = new Folk(here, tracks, lands.gifts, new Sparks(puffs, calm))
    this.fires = new Fires(here)
    this.rising = new Rising(lands, rest)
    this.afar = new Afar(here)
  }

  arrive(ground: Ground): void {
    this.folk.arrive(ground, this.lands.people)
  }

  /* She goes to another ground. */
  leave(): void {
    this.folk.leave()
    this.afar.leave()
  }

  /* Where she sets down by a village of this ground: a little way off, and never on anybody's land. */
  beside(hamlet: Hamlet | undefined, stands: (at: Cell) => boolean): Cell | null {
    const { here } = this
    return hamlet === undefined ? null : asideOf(here, hamlet, here.ground?.trees ?? [], stands)
  }

  /* The fire of the first village. */
  get hearth(): Cell | undefined {
    return this.homes[0]?.hearth
  }

  private get homes(): readonly Hamlet[] {
    return this.here.ground?.hamlets ?? []
  }

  /* While he sleeps the days run too fast for anyone to be seen; only smoke tells of them. When he wakes they come out of their doors. `years`: they run, and count for the village even where he slept too shortly to dream. */
  step(dt: number, guests: Guests, dream: Dream, years: boolean): void {
    const sleeps = dream.share >= 1
    this.owed ||= years && !this.slept
    if (this.slept && !sleeps) {
      this.folk.dawn()
    }
    if (this.owed && (sleeps || !years)) {
      this.folk.forget(guests.table)
      this.owed = false
    }
    this.slept = sleeps
    if (!sleeps) {
      this.folk.step(dt, guests)
    }
  }

  standing(p: Screen, t: number, dream: Dream): Standing[] {
    return [...(this.slept ? [] : this.folk.standing(p, t, dream.share)), ...this.fires.standing(p, this.homes, t * this.pace, dream.homes), ...this.fires.smoke(p, this.homes, t * this.pace, dream.homes)]
  }

  /* What glows by itself, whatever the hour. */
  glow(p: Screen, t: number, dream: Dream): void {
    this.fires.glow(p, this.homes, t * this.pace, { grown: dream.homes, night: dream.night })
  }

  /* The smoke of those one does not see from here. */
  paintAfar(p: Screen, t: number): void {
    this.afar.paint(p, t * this.pace)
  }

  glowAfar(p: Screen, t: number, night: number): void {
    this.afar.glow(p, t * this.pace, night)
  }
}
