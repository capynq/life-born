import type { News } from '../ports'
import type { Will } from '../will'
import { SLEEP } from './aboard.constants'
import { NO_HAND, type Hand } from './steer/hand'
import { AGE } from './steer/night'
import { Pace } from './steer/pace'
import { ENDS, LIE, NEARS } from './steer/steer.constants'
import { Watchman, wokenBy, type Woke } from './steer/watchman'

/* A sleep: how he lies down, how fast the years run, and what wakes him. Once he lies he needs no key to stay. */
export class Sleep {
  /* How deep he sleeps, 0 awake to 1. */
  deep = 0
  /* How far the ring has filled while the key is held. */
  ring = 0
  readonly pace = new Pace()
  readonly watchman = new Watchman()
  /* What woke him the last time; null: he himself. */
  woke: Woke | null = null
  private lies = false
  /* The key went down for this, and has not been let go. */
  private armed = false
  private runs = false
  private to = 0
  /* What he knew of the sky when he lay down; a change of it wakes him. */
  private knew = ''
  /* Life stood on this world at some time while he lay there. */
  private lived = false

  constructor(private readonly runTo: (year: number | null, rate?: number) => void) {}

  /* He lies there, awake or not yet awake. */
  get held(): boolean {
    return this.lies
  }

  /* The key is down and the ring fills. */
  get lying(): boolean {
    return this.armed && !this.lies
  }

  /* The years run. */
  get asleep(): boolean {
    return this.runs
  }

  /* The years stop at once; nothing may leave them running. */
  wake(by: Woke | null = null): void {
    this.woke = by
    this.lies = this.armed = false
    this.ring = 0
    if (this.runs) {
      this.runs = false
      this.runTo(null)
    }
  }

  /* What woke him the last time is told no more. */
  forget(): void {
    this.woke = null
  }

  /* The years stand still and he sleeps on: something is to come up before his eyes. No pace sets them running again in this sleep. */
  rest(): void {
    if (this.runs && !this.pace.rests) {
      this.pace.rests = true
      this.runTo(null)
    }
  }

  /* The world is no more under him. */
  lose(news: News): void {
    if (this.lies) {
      this.wake(ended(news, this.lived))
    }
    this.armed = false
    this.ring = 0
  }

  /* One step of time; `onShip` is whether the pointer is on her. */
  step(dt: number, will: Will, onShip: boolean, news: News, hand: Hand = NO_HAND): void {
    if (this.lies) {
      this.lie(dt, will, news, hand)
    } else {
      this.press(dt, will, onShip, news)
    }
    this.deep = Math.min(1, Math.max(0, this.deep + (this.lies ? dt : -dt) / SLEEP.falls))
    if (this.lies && this.deep >= SLEEP.deep && !this.runs) {
      this.runs = true
      this.to = news.year + lengthOf(news)
      this.runTo(this.to, this.pace.rate)
    }
  }

  private press(dt: number, will: Will, onShip: boolean, news: News): void {
    this.armed = will.act || (will.click !== null && onShip) || (this.armed && (will.rest || (will.held && onShip)))
    this.ring = this.armed ? this.ring + dt / LIE.s : Math.max(0, this.ring - dt * LIE.sinks)
    if (this.armed && this.ring >= 1) {
      this.lies = true
      this.armed = false
      this.ring = 0
      this.woke = null
      this.knew = skyOf(news)
      this.lived = false
      this.pace.begin(news.night.age)
      this.watchman.begin(news.night)
    }
  }

  private lie(dt: number, will: Will, news: News, hand: Hand): void {
    const { pace, watchman } = this
    if (hand.wake || will.click !== null) {
      this.wake()
      return
    }
    const by = watchman.heed(news.night)
    if (by !== null || this.isOver(news)) {
      this.wake(by ?? ended(news, this.lived))
      return
    }
    if (hand.until) {
      watchman.ask(news.night)
    }
    if (pace.turn(dt, hand.pace, news.night.age) && this.runs) {
      this.runTo(this.to, pace.rate)
    }
  }

  /* The run has ended, the sky is another, or the life he slept beside is dead: there is nothing more to sleep for. */
  private isOver(news: News): boolean {
    const { rung, arrived, peopled } = news
    this.lived ||= rung > 0
    return skyOf(news) !== this.knew || (this.runs && arrived) || (this.lived && rung === 0 && !peopled)
  }
}

const skyOf = ({ star, prep }: News): string => `${star}|${prep === null}`

/* What the end of a run shows him: a dark star or a world that is no more, the world whose time runs out, those who rose here, or that life is gone; else nothing. */
function ended({ star, prep, rung, night }: News, lived: boolean): Woke | null {
  const { age: { at }, hot } = night
  const say = (what: Woke['what'], slot?: number): Woke => wokenBy({ what, slot }, night)
  if (star !== 'burns' || prep === null) {
    return say('dark')
  }
  if (hot !== null) {
    return say('sun', hot)
  }
  return at >= AGE.village ? say('age') : lived && rung === 0 ? say('dead') : null
}

/* He is woken while each living world of the star is still alive, once for each, to see it, and before the star itself goes out; to lie down again is his own choice. */
const lengthOf = ({ turns, night: { end } }: News): number => Math.min(SLEEP.years, ...turns.filter((t) => t > SLEEP.brink + SLEEP.slack).map((t) => t - SLEEP.brink), ...(end === null ? [] : ENDS.map((before) => end - before).filter((t) => t > NEARS.end)))
