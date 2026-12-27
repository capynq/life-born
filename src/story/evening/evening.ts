import { hash, mix, smooth, type RGB } from '../base/math'
import { SPIN_SHARE } from '../system/system.constants'
import { DAY, HOURS, LOW_SUN, NIGHT, RING, ROSE } from './evening.constants'

export type Hour = 'day' | 'dusk' | 'night' | 'dawn'

/* When there is an evening at all: he is there and awake, the ground bears life, its sun burns, and he has something in hand that answers what comes with the dark. */
export interface Due {
  readonly runs: boolean
  readonly asleep: boolean
}

/* When he comes to a world: the time by which its globe turns, whether an evening may come there, and whether it is the first he sets foot on at all. */
export interface Comes {
  readonly time: number
  readonly runs: boolean
  readonly first: boolean
}

/* The hour a world had as he left it. */
interface Known {
  readonly hour: Hour
  readonly s: number
  readonly lasts: number
  readonly nights: number
  readonly time: number
}

const blend = (a: RGB, b: RGB, k: number): RGB => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]

/* The hours of a world. They go on while he is away, by the time that turns its globe, so he may come to it at any of them; only his first landing of all is always by day. */
export class Evening {
  /* The first evening comes at once: for `&dusk`. */
  static soon: number | null = null
  /* How many nights he and this world have had: each is another. */
  nights = 0
  hour: Hour = 'day'
  /* Seconds of this hour, and how long it lasts. */
  s = 0
  lasts: number = HOURS.long

  private world: number | null = null
  private time = 0
  private readonly known = new Map<number, Known>()

  arrive(world: number, { time, runs, first }: Comes): void {
    this.leave()
    const known = this.known.get(world)
    /* A ground where no evening comes takes nothing from the hour its world had. */
    this.world = runs || known === undefined ? world : null
    this.time = time
    this.nights = known?.nights ?? 0
    if (first || !runs || Evening.soon !== null) {
      this.begin('day', Evening.soon ?? mix(...HOURS.day, hash(world, 301)))
      return
    }
    this.begin('day', HOURS.long)
    if (known === undefined) {
      this.passes(hash(world, 301) * RING + time / SPIN_SHARE)
      this.nights = this.hour === 'day' ? 0 : 1
      return
    }
    Object.assign(this, { hour: known.hour, s: known.s, lasts: known.lasts })
    this.passes(Math.max(0, time - known.time) / SPIN_SHARE)
  }

  /* While he is on the ground its globe stands still, so what he stayed is in the hour itself. */
  leave(): void {
    const { world, hour, s, lasts, nights, time } = this
    if (world !== null) {
      this.known.set(world, { hour, s, lasts, nights, time })
      this.world = null
    }
  }

  /* So many seconds at once. */
  private passes(s: number): void {
    const rings = Math.floor(s / RING)
    this.nights += rings
    this.s += s - rings * RING
    while (this.s >= this.lasts) {
      const over = this.s - this.lasts
      this.turns()
      this.s = over
    }
  }

  private begin(hour: Hour, lasts: number): void {
    this.hour = hour
    this.lasts = lasts
    this.s = 0
  }

  /* He has slept till it is day again. */
  private wakes(): void {
    if (this.hour !== 'day') {
      this.begin('day', HOURS.long)
    }
  }

  step(dt: number, { runs, asleep }: Due): void {
    if (asleep) {
      this.wakes()
      return
    }
    if (!runs && this.hour === 'day') {
      return
    }
    this.s += dt
    if (this.s >= this.lasts) {
      this.turns()
    }
  }

  private turns(): void {
    if (this.hour === 'day') {
      this.nights++
      this.begin('dusk', HOURS.dusk)
    } else if (this.hour === 'dusk') {
      this.begin('night', HOURS.night)
    } else if (this.hour === 'night') {
      this.begin('dawn', HOURS.dawn)
    } else {
      this.begin('day', HOURS.long)
    }
  }

  private get share(): number {
    return Math.min(1, this.s / this.lasts)
  }

  /* How far it is night, 0 to 1. */
  get dark(): number {
    const { hour, share } = this
    return hour === 'night' ? 1 : hour === 'dusk' ? smooth(0.35, 1, share) : hour === 'dawn' ? 1 - smooth(0, 0.6, share) : 0
  }

  /* What the hour leaves of each colour. */
  get tint(): RGB {
    const { hour, share } = this
    if (hour === 'day') {
      return DAY
    }
    const sun = hour === 'dusk' ? blend(DAY, LOW_SUN, smooth(0, 0.45, share)) : blend(ROSE, DAY, smooth(0.45, 1, share))
    return blend(sun, NIGHT, this.dark)
  }
}
