import type { Screen } from '../../../base/screen'
import type { News } from '../../ports'
import type { Sleep } from '../sleep'
import type { Hand } from './hand'
import { Panel } from './paint/panel'
import { HASTE } from './paint/panel.constants'
import { WokenSign, type Globe } from './paint/wokenSign'
import { COUNT } from './steer.constants'
import { Years } from './years'

/* What a sleeper sees of his sleep: the years, the pace, what is to come, and at the end what woke him. */
export class Steering {
  readonly years = new Years()
  readonly sign = new WokenSign()
  private readonly panel: Panel
  private share = 0
  private slept = false
  private news: News | null = null

  constructor(calm: boolean) {
    this.panel = new Panel(calm)
  }

  /* Once the lying down is under way the letters are cut. */
  step(dt: number, sleep: Sleep, news: News, hand: Hand): void {
    const { held, pace, ring } = sleep
    if (ring > 0) {
      this.panel.bake()
    }
    if (held && !this.slept) {
      this.years.begin(news.year)
    }
    this.slept = held
    this.news = news
    this.share = Math.min(1, Math.max(0, this.share + (held ? dt : -dt) / COUNT.fades))
    this.years.step(dt, news.year, held)
    this.panel.step(dt, pace, hand.pace, hand.until)
    this.sign.step(dt, sleep.woke, held)
  }

  /* He is no longer aboard on this ground: what is still told of his sleep fades. */
  leave(dt: number): void {
    const { years, sign, news } = this
    years.leave()
    years.step(dt, news?.year ?? 0, false)
    sign.leave(dt)
    this.share = Math.max(0, this.share - dt / COUNT.fades)
  }

  /* Another ground: nothing of the last sleep is told any more. */
  drop(): void {
    this.years.drop()
    this.sign.drop()
    this.share = 0
  }

  /* How much faster than at first the days pass about him. */
  hasteOf({ pace }: Sleep): number {
    return HASTE[pace.step]
  }

  paint(p: Screen, { pace, watchman: { goal } }: Sleep, ship: { x: number; y: number }, globe: Globe): void {
    const { news, years, share } = this
    if (news !== null && (share > 0 || years.share > 0)) {
      this.panel.paint(p, { years, age: news.night.age, goal, pace, share })
    }
    this.sign.paint(p, ship, globe)
  }
}
