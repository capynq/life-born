import type { News } from '../ports'
import type { Will } from '../will'
import { SLEEP } from './aboard.constants'

/* A sleep: what holds him in it, when the years run and when they are called off. */
export class Sleep {
  /* How deep he sleeps, 0 awake to 1. */
  deep = 0
  /* What holds him: the button, the key, or nothing. */
  private grip: 'hand' | 'key' | null = null
  private runs = false
  /* How long the button has been down on her. */
  private pressed = 0
  /* What he knew of the sky when he lay down; a change of it wakes him. */
  private knew = ''
  /* Life stood on this world at some time while he lay there. */
  private lived = false

  constructor(private readonly runTo: (year: number | null) => void) {}

  get held(): boolean {
    return this.grip !== null
  }

  /* The years run. */
  get asleep(): boolean {
    return this.runs
  }

  /* The years stop at once; nothing may leave them running. */
  wake(): void {
    this.grip = null
    this.pressed = 0
    if (this.runs) {
      this.runs = false
      this.runTo(null)
    }
  }

  /* One step of time; `onShip` is whether the pointer is on her. */
  step(dt: number, will: Will, onShip: boolean, news: News): void {
    const sky = `${news.star}|${news.prep === null}`
    this.pressed = will.held && onShip ? this.pressed + dt : 0
    if (this.grip === null) {
      this.lie(will, sky)
    } else if (sky !== this.knew || this.isOver(news) || (this.grip === 'hand' ? !will.held : !will.rest)) {
      this.wake()
      this.pressed = -Infinity
    }
    this.deep = Math.min(1, Math.max(0, this.deep + (this.grip === null ? -dt : dt) / SLEEP.falls))
    if (this.grip !== null && this.deep >= SLEEP.deep && !this.runs) {
      this.runs = true
      this.runTo(news.year + lengthOf(news))
    }
  }

  /* The run has ended, or the life he slept beside is dead: there is nothing more to sleep for. */
  private isOver({ rung, arrived, peopled }: News): boolean {
    this.lived ||= rung > 0
    return (this.runs && arrived) || (this.lived && rung === 0 && !peopled)
  }

  private lie(will: Will, sky: string): void {
    if (will.act || this.pressed > SLEEP.hold) {
      this.grip = will.act ? 'key' : 'hand'
      this.knew = sky
      this.lived = false
    }
  }
}

/* He is woken while each living world of the star is still alive, once for each, to see it; to lie down again is his own choice. */
const lengthOf = ({ turns }: News): number => Math.min(SLEEP.years, ...turns.filter((t) => t > SLEEP.brink + SLEEP.slack).map((t) => t - SLEEP.brink))
