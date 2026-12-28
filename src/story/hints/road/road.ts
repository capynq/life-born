import { PLACE_OF } from '../../flight/keys.constants'
import type { Lore } from '../../lore/lore'
import type { Act, Cue, Place, Spot, Waits } from '../cue'
import { Beside, isNear } from './beside'
import { Pace } from './pace'
import { NEAR, PATIENCE, QUIET, RESTS, ROAD, STANDS, THOUGHT } from './road.constants'
import { rankOf, Urges } from './urges'

/* What he sees now. */
export interface Now {
  place: Place
  /* His hands or her engines are at something, or a card is open. */
  busy: boolean
  cues: readonly Cue[]
  /* Where he stands; without it he is taken to stand still. */
  stands?: Spot | null
  /* His own thought is about to come, and what is on the way to what he goes for. */
  waits?: Waits
  serves?(act: Act): boolean
}

/* The tip that stands, also while its thing is out of sight for a moment. */
interface Standing {
  act: Act
  rank: number
  /* How often the act was done when it began. */
  done: number
  /* Seconds it was seen, that its thing is gone, and that he walks away from it. */
  seen: number
  lost: number
  away: number
  /* It was within his reach at the last look, and so far off. */
  near: boolean
  off: number | undefined
}

const LEADS: ReadonlySet<Act> = new Set(ROAD.filter((k) => k.leads === true).map((k) => k.act))
const vainly = (act: Act): string => `vain/${act}`
const TIMES = new Map(ROAD.map(({ act, times = 1 }) => [act, times]))
const BEFORE = new Map(ROAD.map(({ act, beside }, n) => [act, beside ?? ROAD.slice(0, n).filter((k) => k.beside === undefined).map((k) => k.act)]))

/* Decides what is told now, one thing at a time: what he needs badly goes first, then what he stands beside, then the next step of the road that fits where he is, else nothing. */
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
  /* Seconds that each act rests now, whether he had it `before` him and did not do it, and how often it was `cut` short, were it only a glimpse. */
  private readonly rests = new Map<Act, { s: number; before: boolean; cut?: number }>()
  /* How often each was seen and is not kept as told: he turned away, or was only led there. */
  private readonly seen = new Map<Act, number>()
  private readonly pace = new Pace()
  private readonly beside = new Beside()
  /* What was just done leads on: the next is told though the place is new. */
  private leads = false
  private readonly urges = new Urges()

  constructor(private readonly lore: Pick<Lore, 'did' | 'times'>) {}

  /* A tip stands, or the quiet after one: nothing else speaks by itself. */
  get speaks(): boolean {
    return this.stands !== null || this.pause > 0
  }

  /* A tip stands before him. */
  get stood(): boolean {
    return this.stands !== null
  }

  /* So quiet it is here that a key may stand by a thing. */
  get settled(): boolean {
    return this.leads || this.here >= QUIET.place
  }

  learned(act: Act): boolean {
    return this.lore.times(act) >= (TIMES.get(act) ?? 1)
  }

  did(act: Act): void {
    this.urges.met(act)
    if (act === this.stands?.act) {
      this.end(LEADS.has(act) ? QUIET.calm : QUIET.done)
    }
    this.leads = LEADS.has(act)
  }

  step(dt: number, now: Now): void {
    this.pass(dt, now)
    this.goesOn(dt, now)
    if (this.stands === null) {
      this.tip = this.next(now)
      if (this.tip !== null) {
        const { act } = this.tip
        this.stands = { act, rank: rankOf(this.tip), done: this.lore.times(act), seen: 0, lost: 0, away: 0, near: isNear(this.tip), off: this.tip.off }
        this.alone = this.pause = 0
        this.leads = false
      }
    }
  }

  private pass(dt: number, { place, busy, cues, stands = null }: Now): void {
    const group = PLACE_OF[place] ?? place
    if (group === this.group) {
      this.here += dt
    } else {
      this.here = 0
      this.beside.anew()
    }
    this.group = group
    this.calm = busy ? 0 : this.calm + dt
    this.pause -= dt
    this.alone += dt
    this.rests.forEach((k) => (k.s -= dt))
    this.urges.step(dt, cues, busy)
    this.pace.step(dt, stands)
    this.beside.step(dt, cues, this.pace.slow)
  }

  /* The one that stands: it is over when it was done, when he did not follow it or walks away, when its thing is gone, or when something he needs more or a thing he stands beside breaks in. */
  private goesOn(dt: number, now: Now): void {
    const { stands: k } = this
    const { cues } = now
    if (k === null) {
      return
    }
    this.tip = cues.find(({ act, still }) => act === k.act && still !== true) ?? null
    this.sees(dt, k, this.tip)
    if (this.lore.times(k.act) > k.done) {
      this.did(k.act)
    } else if (k.seen >= STANDS.stays) {
      this.leaves(k, QUIET.vain)
    } else if (k.away >= STANDS.away || k.lost > (cues.some((c) => c.need === 'now') ? STANDS.yields : STANDS.lost)) {
      this.leaves(k, QUIET.left)
    } else if (cues.some((c) => rankOf(c) > k.rank && c.act !== k.act && (c.need === 'now' || this.settled))) {
      this.yields(k)
    } else if ((k.rank < 2 && now.waits === 'now') || (k.rank === 0 && (this.byHim(now)?.act ?? k.act) !== k.act)) {
      this.yields(k)
    }
  }

  /* Its whole time begins anew once he stands before its thing. */
  private sees(dt: number, k: Standing, tip: Cue | null): void {
    if (tip === null) {
      k.lost += dt
      return
    }
    const near = isNear(tip)
    k.lost = 0
    k.seen = near && !k.near ? dt : k.seen + dt
    k.away = k.rank === 0 && this.pace.leaves(tip, k.off) ? k.away + dt : 0
    Object.assign(k, { near, off: tip.off, rank: rankOf(tip) })
  }

  /* It was not followed. Only what he had before him for its whole time is kept as told in vain. Danger rests only where its picture stood its whole time. */
  private leaves(k: Standing, pause: number): void {
    const { act, rank, seen } = k
    const [told, whole] = [seen >= STANDS.told, seen >= STANDS.stays]
    if (rank > 0) {
      if (told && (rank === 1 || whole)) {
        this.urges.vain(act)
      }
    } else if (whole && this.tip !== null && (this.tip.far !== true || this.tip.close === true)) {
      this.lore.did(vainly(act))
      this.rests.set(act, { s: this.restOf(act), before: true })
    } else {
      const cut = this.rests.get(act)?.cut ?? 0
      this.seen.set(act, (this.seen.get(act) ?? 0) + (told ? 1 : 0))
      this.rests.set(act, { s: Math.min(RESTS.far, RESTS.left * 2 ** cut), before: false, cut: cut + 1 })
    }
    this.end(pause)
  }

  /* It gives way to something nearer or more urgent, and may come again after that. */
  private yields({ act, rank, seen }: Standing): void {
    if (rank === 1 && seen >= STANDS.told) {
      this.urges.vain(act)
    }
    this.end(0)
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
      this.rests.set(act, { s: this.lore.times(vainly(act)) > 0 ? this.restOf(act) : 0, before: true })
    }
    const { s = 0, before = true } = this.rests.get(act) ?? {}
    return s <= 0 || (!before && isNear(cue) && (this.seen.get(act) ?? 0) < NEAR.again)
  }

  /* The nearest thing he stands beside and has not learned, once his hands are free. */
  private byHim({ place, busy, cues }: Now): Cue | null {
    const free = place !== 'none' && !busy && this.settled && this.calm >= QUIET.calm
    return free ? this.beside.pick(cues, (k) => k.need === undefined && this.open(k), (act) => this.learned(act), this.stands?.act ?? null) : null
  }

  /* Danger speaks in its first moment, wherever he is and whatever he does. While he needs something no step of the road begins. */
  private next(now: Now): Cue | null {
    const { place, busy, cues } = now
    const most = Math.max(0, ...cues.map(rankOf))
    const open = cues.filter((k) => rankOf(k) === most && this.open(k))
    if (most === 2) {
      return open.at(0) ?? null
    }
    if (place === 'none' || busy || now.waits === 'now' || !this.settled || this.calm < QUIET.calm) {
      return null
    }
    if (most === 1) {
      return open.find((k) => (now.waits ?? false) === false || !THOUGHT.has(k.act)) ?? null
    }
    const by = this.pause <= 0 || this.alone >= QUIET.near ? this.byHim(now) : null
    return by ?? (this.pause > 0 || (now.waits ?? false) !== false ? null : this.along(open, now.serves))
  }

  /* The first step of the road that can be done here and does not lead away from what he goes for, once those before it are behind him: done, or seen and not followed. */
  private along(open: readonly Cue[], serves: (act: Act) => boolean = () => true): Cue | null {
    for (const { act } of ROAD) {
      const cue = open.find((k) => k.act === act && serves(act))
      if (cue !== undefined && (this.alone >= PATIENCE || this.reached(act, serves))) {
        return cue
      }
    }
    return null
  }

  /* All that comes before it was told, or leads elsewhere now. */
  reached(act: Act, serves: (act: Act) => boolean = () => true): boolean {
    return (BEFORE.get(act) ?? []).every((k) => !serves(k) || this.learned(k) || this.lore.times(vainly(k)) > 0 || (this.seen.get(k) ?? 0) > 0)
  }
}
