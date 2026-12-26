import { sunAt, type Rgb, type Sun } from '../../../../render/closer/light/sun'
import { clamp, mix, smooth, wrap } from '../../../base/math'
import { DAYS, OVER } from '../aboard.constants'
import type { Ages, Hour } from '../ages/ages'
import { HOURS, NIGHT } from '../ages/ages.constants'

const ALL = HOURS.length
/* The day's mean light has this many quarter steps for one of an hour's. */
const FINE = 256

const between = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

/* The wheel of days over the sleeper: the shadows go round, quicker and quicker, until day and night are one soft light in which they only swing. When he wakes it turns on to the hour the ground is lit by, and stands. */
export class Wheel {
  /* The hour now, 0 to 6. */
  hour = 0
  /* How far the nights and their colours are melted away, and how far the shadows are. */
  soft = 0
  private since = 0
  private rate = 0
  /* Two hours the light lies between, and what each of them and the mean count, of 256 to a quarter step. */
  a = 0
  b = 0
  ka = 4 * FINE
  kb = 0
  ks = 0

  constructor(private readonly calm: boolean) {}

  put(home: number): void {
    this.hour = home
    this.soft = 0
    this.since = 0
    this.rate = 0
    this.weigh()
  }

  /* Whether it stands where the waking eye left it. */
  isHome(home: number): boolean {
    return this.hour === home && this.soft < 0.02
  }

  /* `slows`: there is something to see, and the days pass one by one, `haste` times as fast as at first. */
  step(dt: number, asleep: boolean, home: number, slows = false, haste = 1): void {
    this.since = asleep ? this.since + dt : 0
    if (this.calm) {
      this.soft = clamp(this.soft + (asleep ? dt : -dt) / 1.6)
    } else if (asleep) {
      this.roll(dt, slows, haste)
    } else {
      this.settle(dt, home)
    }
    this.weigh()
  }

  private roll(dt: number, slows: boolean, haste: number): void {
    if (slows) {
      this.rate += (DAYS.slow * haste - this.rate) * Math.min(1, dt * 1.4)
      this.hour = wrap(this.hour + this.rate * ALL * dt, ALL)
      this.soft = Math.max(0, this.soft - dt / DAYS.clears)
      return
    }
    const melt = smooth(DAYS.melt.from, DAYS.melt.to, this.since)
    const to = mix(mix(DAYS.first, DAYS.quick, smooth(DAYS.from, DAYS.to, this.since)), DAYS.swing, melt)
    this.rate += (to - this.rate) * Math.min(1, dt * 3)
    this.hour = wrap(this.hour + this.rate * ALL * dt, ALL)
    this.soft = Math.max(melt, this.soft - dt)
  }

  private settle(dt: number, home: number): void {
    const far = wrap(home - this.hour, ALL)
    const step = Math.min(DAYS.home * ALL, far * 3 + 0.4) * dt
    this.rate = 0
    if (far <= step || far > ALL - 0.01) {
      this.hour = home
      this.soft = Math.max(0, this.soft - dt / OVER.clear)
    } else {
      this.hour = wrap(this.hour + step, ALL)
    }
  }

  private weigh(): void {
    const haze = this.calm ? this.soft : this.soft * DAYS.haze
    const t = smooth(0, 1, this.hour % 1)
    this.a = Math.floor(this.hour) % ALL
    this.b = (this.a + 1) % ALL
    this.ka = Math.round(4 * FINE * (1 - t) * (1 - haze))
    this.kb = Math.round(4 * FINE * t * (1 - haze))
    this.ks = Math.round(FINE * haze)
  }

  /* The light now: where it comes from, its colours, and how far it is night. */
  sun({ hours, tint }: Pick<Ages, 'hours' | 'tint'>): Sun {
    const a = sunOf(hours[this.a], tint)
    const b = sunOf(hours[this.b], tint)
    const t = smooth(0, 1, this.hour % 1)
    const mean = meanOf(hours, tint)
    const soft = (x: Rgb, y: Rgb, z: Rgb): Rgb => between(between(x, y, t), z, this.soft)
    const [x, y, z] = between([a.x, a.y, a.z], [b.x, b.y, b.z], t)
    const long = Math.hypot(x, y, z) || 1
    return { x: x / long, y: y / long, z: z / long, beam: soft(a.beam, b.beam, mean.beam), sky: soft(a.sky, b.sky, mean.sky), lamp: a.lamp, lamps: mix(mix(a.lamps, b.lamps, t), 0.25, this.soft) }
  }
}

const sunOf = ({ side, up }: Hour, tint: Rgb): Sun => sunAt(side, up, tint)

/* The light of all the days' hours in one. */
function meanOf(hours: readonly Hour[], tint: Rgb): { beam: Rgb; sky: Rgb } {
  const suns = hours.filter((_, k) => k !== NIGHT).map((h) => sunOf(h, tint))
  const of = (key: 'beam' | 'sky'): Rgb => suns.reduce<Rgb>((s, { [key]: x }) => [s[0] + x[0] / suns.length, s[1] + x[1] / suns.length, s[2] + x[2] / suns.length], [0, 0, 0])
  return { beam: of('beam'), sky: of('sky') }
}
