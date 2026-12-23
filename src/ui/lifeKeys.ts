import { cardSprite } from './cardSprite'
import { iconUrl } from './civIcons'
import { element } from './dom'
import { iconSvg } from './icons'
import { LIFE_TEXT } from './lifeText'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

export type LifeSide = 'life' | 'card'

/* What the card shows on its other side: its picture and its words. */
export interface OtherSide {
  url: string
  tip: string
}

/* The keys in a card's head while a people is watched (LB-135): two small ones that switch between what is selected and the life line, and "Watching", which ends it. One set, which moves with the side that is open. */
export class LifeKeys {
  readonly root: HTMLSpanElement
  private readonly other: HTMLButtonElement
  private readonly life: HTMLButtonElement
  private readonly pic = cardSprite()
  private url = ''

  constructor(
    private readonly tips: TipLayer,
    pick: (side: LifeSide) => void,
    stop: () => void,
  ) {
    this.root = element('span', 'life-keys')
    const pair = element('span', 'life-pair')
    pair.setAttribute('role', 'group')
    pair.setAttribute('aria-label', LIFE_TEXT.sides)
    this.other = this.key('btn life-other', () => pick('card'))
    this.other.append(this.pic)
    this.life = this.key('btn life-line', () => pick('life'))
    this.life.innerHTML = iconSvg('hourglass')
    this.tip(this.life, LIFE_TEXT.life)
    pair.append(this.other, this.life)
    const watching = this.key('btn-text watch-stop', stop)
    watching.append(cardSprite(iconUrl('watch')), element('span', 'watch-stop-text', LIFE_TEXT.watching))
    watching.setAttribute('aria-pressed', 'true')
    this.tip(watching, LIFE_TEXT.stop)
    this.root.append(pair, watching)
  }

  /* `other` is null while nothing is selected: the life line is all there is. */
  show(side: LifeSide, other: OtherSide | null): void {
    this.other.hidden = other === null
    this.life.hidden = other === null
    this.other.setAttribute('aria-pressed', String(side === 'card'))
    this.life.setAttribute('aria-pressed', String(side === 'life'))
    if (other !== null) {
      this.tip(this.other, other.tip)
      if (other.url !== this.url) {
        this.url = other.url
        this.pic.style.backgroundImage = `url(${other.url})`
      }
    }
  }

  private tip(node: HTMLElement, text: string): void {
    if (node.dataset.tip !== text) {
      node.dataset.tip = text
      node.setAttribute('aria-label', text)
      refreshElementTip(this.tips, node)
    }
  }

  private key(name: string, act: () => void): HTMLButtonElement {
    const node = element('button', name)
    node.type = 'button'
    attachElementTip(this.tips, node)
    node.addEventListener('click', act)
    return node
  }
}
