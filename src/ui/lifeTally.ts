import { element, setText } from './dom'
import { iconSvg } from './icons'
import { TICK_MS } from './lifeLine.constants'
import type { StripView } from './lifeLine.types'
import { LIFE_TEXT } from './lifeText'
import { attachElementTip, type TipLayer } from './tooltip'

/* The stars the people watched holds, with the last ones won or lost beside them for a moment. */
export class LifeTally {
  readonly root: HTMLSpanElement
  private readonly stars: HTMLSpanElement
  private readonly tick: HTMLSpanElement
  private readonly arrow: HTMLSpanElement
  private readonly delta: HTMLSpanElement
  private countAt = -1
  private timer: ReturnType<typeof setTimeout> | null = null

  constructor(tips: TipLayer) {
    this.root = element('span', 'life-tally')
    this.root.tabIndex = 0
    this.root.dataset.tip = LIFE_TEXT.stars
    this.root.setAttribute('role', 'img')
    attachElementTip(tips, this.root)
    this.stars = element('span', 'life-num')
    const star = element('span', 'life-pic')
    star.innerHTML = iconSvg('starCount')
    this.tick = element('span', 'life-tick')
    this.arrow = element('span', 'life-pic')
    this.delta = element('span')
    this.tick.append(this.arrow, this.delta)
    this.root.append(this.stars, star, this.tick)
  }

  forget(): void {
    this.countAt = -1
    this.tick.className = 'life-tick'
  }

  show(count: StripView['count']): void {
    this.root.hidden = count === null
    if (count === null) {
      return
    }
    setText(this.stars, String(count.stars))
    this.root.setAttribute('aria-label', `${LIFE_TEXT.stars}: ${count.stars}`)
    if (count.at === this.countAt) {
      return
    }
    const first = this.countAt < 0
    this.countAt = count.at
    if (first || count.delta === 0) {
      return
    }
    const up = count.delta > 0
    this.arrow.innerHTML = iconSvg(up ? 'rise' : 'fall')
    setText(this.delta, String(Math.abs(count.delta)))
    this.tick.className = `life-tick ${up ? 'is-up' : 'is-down'}`
    if (this.timer !== null) {
      clearTimeout(this.timer)
    }
    this.timer = setTimeout(() => {
      this.tick.className = 'life-tick'
      this.timer = null
    }, TICK_MS)
  }
}
