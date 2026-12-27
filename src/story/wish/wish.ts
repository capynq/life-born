import { clamp, smooth } from '../base/math'
import type { Screen } from '../base/screen'
import { Soft } from '../base/soft'
import { Still } from '../base/still'
import { Stage } from '../hints/film/stage'
import type { Lore } from '../lore/lore'
import { CLOUD, paintCloud, STAGE } from './thought/cloud'
import { SCENES } from './thought/scenes'
import { paintSign, SIGN } from './sign'
import { FLIES, GLAD, HOLDS, LOOKS, PLACE, THINKS } from './wish.constants'
import { TANKS, wishBy, wishOf, type Known, type Wish, type WishId } from './wishes'

interface Spot { x: number; y: number }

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
}

/* The wish was shown as his thought. */
const thought = (id: WishId): string => `wish/${id}`
/* So long a thought waits for its moment. */
const patienceFor = (id: WishId = 'ground'): number => (id in TANKS ? THINKS.needs : THINKS.waits)
/* That she runs low on something: the keys that have to do with it join the others then. */
const LOWS: Partial<Record<WishId, string>> = { air: 'air/low', fuel: 'fuel/low', mend: 'hull/low' }
/* So often he was glad to be at another star. */
const JOY = 'joy/star'
const MARKS = 4
/* The moment of the two pictures in which they stand still. */
const POSE = 0.8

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
  private readonly goal = new Stage(STAGE)
  private readonly gain = new Stage(STAGE)
  private readonly still = new Still()
  private posed: WishId | null = null
  private away = false
  /* The wish whose pictures move in the cloud, and the beat they were painted at last: one of the two at each. */
  private moves: WishId | null = null
  private beat = 0
  private t = 0
  private last: Spot = { x: 0, y: 0 }

  constructor(private readonly lore: Pick<Lore, 'did' | 'times'>, private readonly knows: () => Known, private readonly calm: boolean) {}

  get id(): WishId | null {
    return this.wish?.id ?? null
  }

  get now(): Wish | null {
    return this.wish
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

  /* He has not thought of it yet. */
  private get fresh(): boolean {
    return this.wish !== null && this.joy === null && this.lore.times(thought(this.wish.id)) === 0
  }

  step(dt: number, { quiet, works = false, breaks, hides, away = false }: Moment): void {
    this.t += this.calm ? 0 : dt
    this.due -= dt
    if (this.due <= 0 || this.known === null) {
      this.due = LOOKS
      this.known = this.knows()
      this.arrives()
    }
    this.turns(dt, works ? 0 : dt, this.known, quiet)
    this.ponder(dt, works ? 0 : dt, quiet && !hides, breaks || hides)
    this.flies = Math.min(1, this.flies + dt / FLIES)
    this.leads(away)
    const stands = !hides && this.thinks === null && (!this.fresh || this.waits > patienceFor(this.wish?.id)) && !this.leaves
    this.share.step(stands ? 1 : 0, dt)
  }

  /* The first of its two pictures is another: it comes up anew with that. */
  private leads(away: boolean): void {
    if (away !== this.away) {
      this.away = away
      this.posed = this.moves = null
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
      if (this.joy < GLAD) {
        return
      }
      this.joy = null
      this.takes(wishOf(known))
      return
    }
    const { wish } = this
    if (wish === null) {
      this.takes(wishOf(known))
    } else if (wish.done(known)) {
      this.joy = 0
      this.thinks = null
      this.other = 0
    } else if (wishOf(known, wish.id) === wish) {
      this.other = 0
    } else {
      this.other += waits
      const next = wishOf(known, wish.id)
      this.comes = this.lore.times(thought(next.id)) === 0
      this.leaves = this.other > HOLDS && (quiet || !this.comes || this.other > patienceFor(next.id))
      if (this.leaves && this.share.x < 0.05) {
        this.takes(next)
      }
    }
  }

  private takes(wish: Wish): void {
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

  private ponder(dt: number, waits: number, quiet: boolean, breaks: boolean): void {
    if (this.thinks === null) {
      this.waits += waits
      if (this.fresh && quiet) {
        this.thinks = 0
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
      this.flies = 0
      this.share.put(1)
    }
    this.thinks = null
    this.waits = 0
  }

  /* `him`: the head of him who thinks, or she, in the picture; `half`: how far that reaches up and down. */
  paint(p: Screen, him: Spot & { half: number }): void {
    const { wish, thinks } = this
    if (wish === null) {
      return
    }
    if (thinks !== null) {
      this.cloud(p, wish, him, thinks)
      return
    }
    const a = Math.round(clamp(this.share.x) * 32) / 32 * PLACE.dim
    if (a < 0.03) {
      return
    }
    const way = smooth(0, 1, this.flies)
    const x = Math.round(this.last.x + (PLACE.x - this.last.x) * way)
    const y = Math.round(this.last.y + (p.h - (p.w < PLACE.narrow ? PLACE.over : PLACE.y) - this.last.y) * way)
    const glad = this.joy === null ? 0 : Math.round((this.joy / GLAD) * 30) / 30
    const left = wish.id === 'mend' ? (this.known?.hurt ?? 0) : 0
    this.pose(wish.id)
    const shown = { pics: [this.goal.s, this.gain.s] as const, x, y, a, marks: wish.id === 'mend' ? { all: MARKS, left } : null, glad }
    this.still.paint(p, `${wish.id}|${this.goes}|${x}|${y}|${a}|${left}|${glad}`, [y - SIGN.high, y + SIGN.high], (s) => paintSign(s, shown))
  }

  /* The two pictures as they stand in its place. */
  private pose(id: WishId): void {
    if (this.posed === id) {
      return
    }
    this.posed = id
    this.moves = null
    this.goal.set(POSE, 0, [0, 1])
    this.gain.set(POSE, 0, [0, 1])
    SCENES[this.goes][0](this.goal)
    SCENES[id][1](this.gain)
  }

  private cloud(p: Screen, { id }: Wish, him: Spot & { half: number }, thinks: number): void {
    const { goal, gain, calm, t } = this
    const first = this.moves !== id
    const beat = Math.floor(t * THINKS.beats)
    this.posed = null
    this.moves = id
    const a = smooth(0, THINKS.fades, thinks) * smooth(THINKS.s, THINKS.s - THINKS.fades, thinks)
    const [f, g] = calm ? [0.8, 0.8] : [clamp(thinks / (THINKS.s * 0.6)), clamp((thinks - THINKS.next) / (THINKS.s * 0.6))]
    if (first || (beat !== this.beat && beat % 2 === 0)) {
      goal.set(f, t, [0, 1])
      SCENES[this.goes][0](goal)
    }
    if (beat !== this.beat && beat % 2 === 1) {
      gain.set(g, t, [0, 1])
      SCENES[id][1](gain)
    }
    this.beat = beat
    const x = clamp(him.x, CLOUD.w + THINKS.side, p.w - CLOUD.w - THINKS.side)
    const above = him.y - him.half - THINKS.over - CLOUD.h
    const over = above > THINKS.top + CLOUD.h * 0.6
    const y = over ? Math.max(above, THINKS.top + CLOUD.h) : Math.min(him.y + him.half + THINKS.over + CLOUD.h, p.h - THINKS.foot - CLOUD.h)
    this.last = { x, y }
    paintCloud(p, [goal.s, gain.s], { x, y }, { x: him.x, y: him.y + (over ? -him.half : him.half) }, calm ? Math.round(a) : a, calm ? 1 : smooth(THINKS.next - 0.4, THINKS.next, thinks))
  }
}
