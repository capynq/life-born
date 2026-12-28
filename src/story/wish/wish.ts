import type { Screen } from '../base/screen'
import { Soft } from '../base/soft'
import type { Body } from '../hints/near/clear'
import type { Lore } from '../lore/lore'
import { OPEN, type Told } from '../rounds/told'
import { Shows } from './shows'
import { BEAT, FLIES, GLAD, HOLDS, LOOKS, PLACE, THINKS } from './wish.constants'
import { presses, wishBy, wishOf, type Known, type Wish, type WishId } from './wishes'

/* `quiet`: a thought may come now. `works`: his hands are at something, and what he wishes for next can wait. `breaks`: danger is there. `hides`: nothing of his is shown, as while he sleeps. */
export interface Moment {
  quiet: boolean
  works?: boolean
  breaks: boolean
  hides: boolean
  /* A blow is fresh on him. */
  hurt?: boolean
  /* He stands on a ground that has nothing for it: he has to go up first. */
  away?: boolean
  /* What the first of its pictures shows is done. */
  half?: boolean
}

/* The wish was shown as his thought. */
const thought = (id: WishId): string => `wish/${id}`
/* So long a thought waits for its moment. */
const patienceFor = (id: WishId = 'ground'): number => (presses(id) ? THINKS.needs : THINKS.waits)
/* That she runs low on something: the keys that have to do with it join the others then. */
const LOWS: Partial<Record<WishId, string>> = { air: 'air/low', fuel: 'fuel/low', mend: 'hull/low' }
/* So often he was glad to be at another star. */
const JOY = 'joy/star'

/* The one thing he goes for. It comes up by him once as a thought, goes to its place and stands there still; when it came true a light stands on it, and the next one comes. */
export class Wishing {
  private wish: Wish | null = null
  private known: Known | null = null
  private due = 0
  /* Seconds of the thought, null for none; of its way to its place; of the light on what came true; that another wish is there; and that the thought waits. */
  private thinks: number | null = null
  private flies = 1
  private joy: number | null = null
  private other = 0
  private leaves = false
  /* The one after it is new to him. */
  private comes = false
  private waits = 0
  private readonly share = new Soft(0, PLACE.eager)
  private readonly beneath = new Soft(0, PLACE.eager)
  /* What he wished for when something came that can not wait; and that this one is still to be thought of, however often he has. */
  private under: Wish | null = null
  private calls = false
  /* He asked what it was. */
  private recalls = false
  private readonly shows: Shows
  private away = false
  private half = false
  private t = 0

  constructor(private readonly lore: Pick<Lore, 'did' | 'times'>, private readonly knows: () => Known, private readonly calm: boolean, private readonly byKeys: () => boolean = () => false) {
    this.shows = new Shows(calm)
  }

  get id(): WishId | null {
    return this.wish?.id ?? null
  }

  get now(): Wish | null {
    return this.wish
  }

  /* What waits beneath it. */
  get waiting(): WishId | null {
    return this.under?.id ?? null
  }

  /* It has just come true. */
  get glad(): boolean {
    return this.joy !== null
  }

  get thinking(): boolean {
    return this.thinks !== null
  }

  /* His thought stands before him, or comes in the next quiet moment. */
  get speaks(): boolean {
    return this.thinks !== null || this.comes || (this.fresh && this.waits < patienceFor(this.wish?.id))
  }

  /* What can not wait has come, and he has not thought of it yet. */
  get presses(): boolean {
    return this.calls && this.thinks === null && !this.overdue
  }

  /* His thought has waited longer than it should. */
  get overdue(): boolean {
    return this.fresh && this.waits >= patienceFor(this.wish?.id)
  }

  /* He has not thought of it yet, or it is one that comes back and is there again. */
  private get fresh(): boolean {
    return this.wish !== null && this.joy === null && (this.calls || this.lore.times(thought(this.wish.id)) === 0)
  }

  /* The pictures in their place are at this point, and he can ask for the thought again. */
  over(p: Pick<Screen, 'w' | 'h'>, x: number, y: number): boolean {
    return this.wish !== null && this.joy === null && this.thinks === null && this.share.x > 0.5 && this.shows.over(p, x, y)
  }

  recall(): void {
    this.recalls = true
  }

  step(dt: number, { quiet, works = false, breaks, hides, away = false, half = false }: Moment): void {
    this.t += this.calm ? 0 : dt
    this.due -= dt
    if (this.due <= 0 || this.known === null) {
      this.due = LOOKS
      this.known = this.knows()
      this.arrives()
    }
    this.turns(dt, works ? 0 : dt, this.known, quiet)
    this.ponder(dt, quiet && !hides, breaks || hides)
    this.flies = Math.min(1, this.flies + dt / FLIES)
    this.leads(away)
    this.half = half && !away
    const stands = !hides && this.thinks === null && (!this.fresh || this.calls || this.waits > patienceFor(this.wish?.id)) && !this.leaves
    this.share.step(stands ? 1 : 0, dt)
    this.beneath.step(this.under !== null && !hides ? 1 : 0, dt)
  }

  /* The first of its two pictures is another: it comes up anew with that. */
  private leads(away: boolean): void {
    if (away !== this.away) {
      this.away = away
      this.shows.again()
      this.share.put(0)
    }
  }

  private get goes(): WishId {
    return this.away ? 'up' : this.wish?.id ?? 'up'
  }

  /* He has come to another star: that was his wish until now. */
  private arrives(): void {
    const { lore } = this
    if (this.wish === null && lore.times('leap') > lore.times(JOY)) {
      while (lore.times(JOY) < lore.times('leap')) {
        lore.did(JOY)
      }
      this.wish = wishBy('star')
      this.joy = 0
    }
  }

  /* What he went for makes room only once another can come up as a thought, or that has waited long enough: his place is not empty while he works. */
  private turns(dt: number, waits: number, known: Known, quiet: boolean): void {
    this.leaves = this.comes = false
    if (this.joy !== null) {
      this.joy += dt
      if (this.joy < GLAD + BEAT) {
        this.comes = this.lore.times(thought(wishOf(known, this.under?.id).id)) === 0
        return
      }
      this.joy = null
      this.takes(wishOf(known, this.under?.id))
      return
    }
    const { wish } = this
    const next = wishOf(known, wish?.id)
    if (wish === null) {
      this.takes(next)
    } else if (wish.done(known)) {
      this.joy = 0
      this.thinks = null
      this.other = 0
    } else if (next === wish) {
      this.other = 0
    } else if (presses(next.id)) {
      this.takes(next)
      this.calls = true
    } else {
      this.other += waits
      this.comes = this.lore.times(thought(next.id)) === 0
      this.leaves = this.other > HOLDS && (quiet || !this.comes || this.other > patienceFor(next.id))
      if (this.leaves && this.share.x < 0.05) {
        this.takes(next)
      }
    }
  }

  /* What can not wait takes the place at once, and the one before it waits beneath. */
  private takes(wish: Wish): void {
    this.under = !presses(wish.id) ? null : this.wish === null || this.wish.done(this.known ?? this.knows()) || presses(this.wish.id) ? this.under : this.wish
    this.calls = this.recalls = false
    const low = LOWS[wish.id]
    if (low !== undefined && this.lore.times(low) === 0) {
      this.lore.did(low)
    }
    this.wish = wish
    this.other = 0
    this.waits = 0
    this.flies = 1
    this.thinks = null
    this.share.put(0)
  }

  /* Whatever is before him, its sign comes to its place after a while also without a thought. */
  private ponder(dt: number, quiet: boolean, breaks: boolean): void {
    if (this.thinks === null) {
      this.waits += dt
      if (!breaks && (this.recalls || (this.fresh && quiet))) {
        this.thinks = 0
        this.recalls = false
      }
      return
    }
    this.thinks += dt
    if (this.thinks < THINKS.s && !breaks) {
      return
    }
    /* Danger may break in on it: what he had time to see he has thought of. */
    if (this.wish !== null && this.thinks > THINKS.s / 2) {
      this.lore.did(thought(this.wish.id))
      this.calls = false
      this.flies = 0
      this.share.put(1)
    }
    this.thinks = null
    this.waits = 0
  }

  /* Where his thought stands in the picture. */
  get stands(): Body | null {
    return this.thinks === null ? null : this.shows.cloudy
  }

  /* `him`: the head of him who thinks, or she, in the picture; `half`: how far that reaches up and down; `told`: what his last look told. */
  paint(p: Screen, him: { x: number; y: number; half: number }, told: Told = OPEN): void {
    const { wish, thinks, shows, goes, under, share, flies, joy } = this
    if (wish === null) {
      return
    }
    shows.tells(told)
    if (under !== null) {
      shows.beneath(p, under.id, this.beneath.x)
    }
    if (thinks !== null) {
      shows.cloud(p, { id: wish.id, goes, byKeys: this.byKeys() }, him, thinks, this.t)
    } else if (joy === null || joy < GLAD) {
      shows.sign(p, { id: wish.id, goes, a: share.x, flies, left: wish.id === 'mend' ? (this.known?.hurt ?? 0) : 0, glad: (joy ?? 0) / GLAD, half: this.half })
    }
  }
}
