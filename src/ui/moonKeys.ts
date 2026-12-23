import { cardIconUrl } from './cardIcons'
import { cardSprite } from './cardSprite'
import { CARD_TEXT } from './cardText'
import { element } from './dom'
import { attachElementTip, type TipLayer } from './tooltip'

/* Past this many, the moons stand in two short rows. */
const ONE_ROW = 3

export interface MoonKeysView {
  tips: readonly string[]
  /* The moon the card shows, or null. */
  current: number | null
}

/* A world's moons as small keys beside it (LB-135); the tip of each has its name and kind. */
export class MoonKeys {
  readonly root: HTMLDivElement
  private readonly keys: HTMLButtonElement[] = []
  private sig = ''

  constructor(
    private readonly tips: TipLayer,
    private readonly pick: (index: number) => void,
  ) {
    this.root = element('div', 'card-moons')
    this.root.setAttribute('role', 'group')
    this.root.setAttribute('aria-label', CARD_TEXT.moons)
    this.root.hidden = true
  }

  show(view: MoonKeysView | null, framed: boolean): void {
    this.root.hidden = view === null || view.tips.length === 0
    if (view === null) {
      return
    }
    const sig = `${view.tips.join('|')}|${view.current}|${framed}`
    if (sig === this.sig) {
      return
    }
    this.sig = sig
    this.root.classList.toggle('is-many', view.tips.length > ONE_ROW)
    while (this.keys.length < view.tips.length) {
      this.keys.push(this.make(this.keys.length))
    }
    this.keys.forEach((node, k) => {
      const tip = view.tips[k]
      node.hidden = tip === undefined
      if (tip === undefined) {
        return
      }
      const here = k === view.current
      node.classList.toggle('is-current', here && framed)
      if (here) {
        node.setAttribute('aria-current', 'true')
      } else {
        node.removeAttribute('aria-current')
      }
      node.dataset.tip = tip
      node.setAttribute('aria-label', tip)
    })
  }

  private make(index: number): HTMLButtonElement {
    const node = element('button', 'btn moon-link')
    node.type = 'button'
    node.append(cardSprite(cardIconUrl('moon')))
    attachElementTip(this.tips, node)
    node.addEventListener('click', () => this.pick(index))
    this.root.append(node)
    return node
  }
}
