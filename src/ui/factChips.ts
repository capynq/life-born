import { cardSprite } from './cardSprite'
import { element, setText } from './dom'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

/* One short fact on the card: a quiet label and its value; the whole line is its tip. */
export interface FactChip {
  /* A picture in the label's place. */
  icon?: string
  label: string
  text: string
  tip: string
}

/* So few facts are set larger. */
const FEW = 3

interface ChipNode {
  node: HTMLSpanElement
  icon: HTMLSpanElement
  label: HTMLSpanElement
  value: HTMLSpanElement
}

/* The card's short facts (LB-135), a few beside each other. */
export class FactChips {
  readonly root: HTMLDivElement
  private readonly nodes: ChipNode[] = []

  constructor(private readonly tips: TipLayer) {
    this.root = element('div', 'card-facts')
    this.root.hidden = true
  }

  show(chips: readonly FactChip[]): void {
    this.root.hidden = chips.length === 0
    this.root.classList.toggle('is-few', chips.length <= FEW)
    while (this.nodes.length < chips.length) {
      this.nodes.push(this.make())
    }
    this.nodes.forEach((n, k) => {
      const chip = chips[k]
      n.node.hidden = chip === undefined
      if (chip === undefined) {
        return
      }
      const url = chip.icon === undefined ? '' : `url(${chip.icon})`
      if (n.icon.style.backgroundImage !== url) {
        n.icon.style.backgroundImage = url
      }
      n.icon.hidden = url === ''
      n.label.hidden = chip.label === ''
      setText(n.label, chip.label)
      setText(n.value, chip.text)
      if (n.node.dataset.tip !== chip.tip) {
        n.node.dataset.tip = chip.tip
        n.node.setAttribute('aria-label', chip.tip)
        refreshElementTip(this.tips, n.node)
      }
    })
  }

  private make(): ChipNode {
    const node = element('span', 'card-fact')
    node.tabIndex = 0
    node.setAttribute('role', 'img')
    const label = element('span', 'card-fact-label')
    const value = element('span', 'card-fact-value')
    const icon = cardSprite()
    node.append(icon, label, value)
    attachElementTip(this.tips, node)
    this.root.append(node)
    return { node, icon, label, value }
  }
}
