import { cardSprite } from './cardSprite'
import { element, setText } from './dom'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

export interface CivBadgeView {
  icon: string
  text: string
  tone: string
  tip: string
}

/* A people's state now, or its stage, as a small plate in the head of a card. */
export class CivBadge {
  readonly root: HTMLSpanElement
  private readonly icon = cardSprite()
  private readonly text = element('span')
  private sig = ''

  constructor(private readonly tips: TipLayer) {
    this.root = element('span', 'civ-badge')
    this.root.append(this.icon, this.text)
    this.root.tabIndex = 0
    this.root.setAttribute('role', 'img')
    attachElementTip(tips, this.root)
  }

  show(badge: CivBadgeView): void {
    const sig = `${badge.icon}|${badge.text}|${badge.tone}|${badge.tip}`
    if (sig === this.sig) {
      return
    }
    this.sig = sig
    this.root.hidden = badge.text === ''
    this.root.className = `civ-badge is-${badge.tone}`
    this.icon.style.backgroundImage = badge.icon === '' ? '' : `url(${badge.icon})`
    setText(this.text, badge.text)
    this.root.setAttribute('aria-label', badge.text)
    this.root.dataset.tip = badge.tip
    refreshElementTip(this.tips, this.root)
  }
}
