import { PLACE_OF } from '../../flight/keys.constants'
import type { Lore } from '../../lore/lore'
import type { Act, Cue, Place } from '../cue'
import { PATIENCE, QUIET, RESTS, ROAD, STANDS } from './road.constants'
import { rankOf, Urges } from './urges'

/* What he sees now. */
export interface Now {
  place: Place
  /* His hands or her engines are at something, or a card is open. */
  busy: boolean
  cues: readonly Cue[]
}

/* The tip that stands, also while its thing is out of sight for a moment. */
interface Standing {
  act: Act
  rank: number
  /* How often the act was done when it began. */
  done: number
  /* Seconds it was seen, and that its thing is gone. */
  seen: number
  lost: number
  /* Seen long enough to have been told, and kept as that. */
  told: boolean
}

const LEADS: ReadonlySet<Act> = new Set(ROAD.filter((k) => k.leads === true).map((k) => k.act))
const vainly = (act: Act): string => `vain/${act}`
const TIMES = new Map(ROAD.map(({ act, times = 1 }) => [act, times]))
const BEFORE = new Map(ROAD.map(({ act, beside }, n) => [act, beside ?? ROAD.slice(0, n).filter((k) => k.beside === undefined).map((k) => k.act)]))

/* Decides what is told now, one thing at a time: what he needs badly goes first, then the next step of the road that fits where he is, else nothing. */
export class Road {
  /* Told now, with its moving picture. */
  tip: Cue | null = null
  private stands: Standing | null = null
  private group = ''
  /* Seconds he has been here, since his hands were at something, that nothing may be told yet, and since the last tip. */
  private here = 0
  private calm = 0
  private pause = 0
  private alone = 0
  /* Seconds of glimpses too short to be a telling, and that each act rests now. */
  private readonly glimpsed = new Map<Act, number>()
  private readonly rests = new Map<Act, number>()
  /* What was just done leads on: the next is told though the place is new. */
  private leads = false
  private readonly urges = new Urges()

  constructor(private readonly lore: Pick<Lore, 'did' | 'times'>) {}

  /* A tip stands, or the quiet after one: nothing else speaks by itself. */
  get speaks(): boolean {
    return this.stands !== null || this.pause > 0
  }

  /* So quiet it is here that a key may stand by a thing. */
  get settled(): boolean {
    return this.leads || this.here >= QUIET.place
  }

  learned(act: Act): boolean {
    return this.lore.times(act) >= (TIMES.get(act) ?? 1)
  }

  did(act: Act): void {
    this.glimpsed.delete(act)
    this.urges.met(act)
    if (act === this.stands?.act) {
      this.end(LEADS.has(act) ? QUIET.calm : QUIET.done)
    }
    this.leads = LEADS.has(act)
  }

  step(dt: number, now: Now): void {
    this.pass(dt, now)
    this.goesOn(dt, now.cues)
    if (this.stands === null) {
      this.tip = this.next(now)
      if (this.tip !== null) {
        const { act } = this.tip
        this.stands = { act, rank: rankOf(this.tip), done: this.lore.times(act), seen: this.glimpsed.get(act) ?? 0, lost: 0, told: false }
        this.alone = this.pause = 0
        this.leads = false
      }
    }
  }

  private pass(dt: number, { place, busy, cues }: Now): void {
    const group = PLACE_OF[place] ?? place
    this.here = group === this.group ? this.here + dt : 0
    this.group = group
    this.calm = busy ? 0 : this.calm + dt
    this.pause -= dt
    this.alone += dt
    this.rests.forEach((s, act) => this.rests.set(act, s - dt))
    this.urges.step(dt, cues, busy)
  }

  /* The one that stands: it is over when it was done, when he did not follow it, when its thing is gone, or when something he needs more breaks in. */
  private goesOn(dt: number, cues: readonly Cue[]): void {
    const { stands: k } = this
    if (k === null) {
      return
    }
    this.tip = cues.find(({ act, still }) => act === k.act && still !== true) ?? null
    if (this.tip === null) {
      k.lost += dt
    } else {
      k.lost = 0
      k.seen += dt
      k.rank = rankOf(this.tip)
    }
    if (!k.told && k.seen >= STANDS.told) {
      k.told = true
      this.lore.did(vainly(k.act))
    }
    if (this.lore.times(k.act) > k.done) {
      this.did(k.act)
    } else if (k.seen >= STANDS.stays) {
      this.leaves(k, QUIET.vain, RESTS.left)
    } else if (k.lost > (cues.some((c) => c.need === 'now') ? STANDS.yields : STANDS.lost)) {
      this.leaves(k, QUIET.left, RESTS.left)
    } else if (cues.some((c) => rankOf(c) > k.rank && c.act !== k.act && (c.need === 'now' || this.settled))) {
      this.leaves(k, 0, 0)
    }
  }

  /* It was not followed. Told, it rests, twice as long each time; a glimpse of it rests for `glimpse` seconds. Danger rests only where its picture stood its whole time. */
  private leaves(k: Standing, pause: number, glimpse: number): void {
    const { act, rank, seen, told } = k
    if (rank === 0) {
      this.glimpsed.set(act, told ? 0 : seen)
      this.rests.set(act, told ? this.restOf(act) : glimpse)
    } else if (told && (rank === 1 || seen >= STANDS.stays)) {
      this.urges.vain(act)
    }
    this.end(pause)
  }

  private end(pause: number): void {
    this.stands = null
    this.tip = null
    this.pause = pause
    this.alone = 0
  }

  private restOf(act: Act): number {
    return Math.min(RESTS.most, RESTS.first * 2 ** (this.lore.times(vainly(act)) - 1))
  }

  /* It may be told: a need when it asks, a step while it is not learned and does not rest. One told in vain before he left the game begins by resting. */
  private open(cue: Cue): boolean {
    const { act, still, need } = cue
    if (still === true || need !== undefined) {
      return still !== true && this.urges.asks(cue, this.learned(act))
    }
    if (this.learned(act)) {
      return false
    }
    if (!this.rests.has(act)) {
      this.rests.set(act, this.lore.times(vainly(act)) > 0 ? this.restOf(act) : 0)
    }
    return (this.rests.get(act) ?? 0) <= 0
  }

  /* Danger speaks in its first moment, wherever he is and whatever he does. While he needs something no step of the road begins. */
  private next({ place, busy, cues }: Now): Cue | null {
    const most = Math.max(0, ...cues.map(rankOf))
    const open = cues.filter((k) => rankOf(k) === most && this.open(k))
    if (most === 2) {
      return open.at(0) ?? null
    }
    if (place === 'none' || busy || !this.settled || this.calm < QUIET.calm) {
      return null
    }
    return most === 1 ? (open.at(0) ?? null) : this.pause > 0 ? null : this.along(open)
  }

  /* The first step of the road that can be done here, once those before it are behind him: done, or told once and not followed. */
  private along(open: readonly Cue[]): Cue | null {
    for (const { act } of ROAD) {
      const cue = open.find((k) => k.act === act)
      if (cue !== undefined && (this.alone >= PATIENCE || this.reached(act))) {
        return cue
      }
    }
    return null
  }

  /* All that comes before it was told. */
  reached(act: Act): boolean {
    return (BEFORE.get(act) ?? []).every((k) => this.learned(k) || this.lore.times(vainly(k)) > 0)
  }
}
