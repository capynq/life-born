import { element, setText } from './dom'
import { iconSvg } from './icons'
import type { PeopleStars } from './people/peopleCard.types'
import { PEOPLE_TEXT, starsLabel } from './people/peopleText'
import { attachElementTip, type TipLayer } from './tooltip'

/* The stars the people shown holds, with the last ones won or lost beside them while they are news (starTide.ts). */
export class LifeTally {
  readonly root: HTMLSpanElement
  private readonly stars: HTMLSpanElement
  private readonly tick: HTMLSpanElement
  private readonly arrow: HTMLSpanElement
  private readonly delta: HTMLSpanElement
  private sig = ''

  constructor(tips: TipLayer) {
    this.root = element('span', 'life-tally')
    this.root.tabIndex = 0
    this.root.dataset.tip = PEOPLE_TEXT.stars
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

  show(count: PeopleStars | null): void {
    this.root.hidden = count === null
    const sig = count === null ? '' : `${count.stars}|${count.delta}`
    if (count === null || sig === this.sig) {
      return
    }
    this.sig = sig
    const { stars, delta } = count
    setText(this.stars, String(stars))
    this.root.setAttribute('aria-label', starsLabel(stars, delta))
    this.tick.className = `life-tick${delta > 0 ? ' is-up' : delta < 0 ? ' is-down' : ''}`
    if (delta !== 0) {
      this.arrow.innerHTML = iconSvg(delta > 0 ? 'rise' : 'fall')
      setText(this.delta, String(Math.abs(delta)))
    }
  }
}
