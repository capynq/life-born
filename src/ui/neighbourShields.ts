import { artBox } from './artUnit'
import { neighbourTip, CARD_TEXT } from './cardText'
import { EMBLEM_LARGE, iconUrl } from './civIcons'
import type { CivRelation } from './civTab'
import { cardSprite } from './cardSprite'
import { element } from './dom'
import { attachElementTip, type TipLayer } from './tooltip'

/* The peoples they have met (LB-135), as shields at the end of the row of pictures: the tip has the name and how they stand, a click goes there. */
export class NeighbourShields {
  readonly root: HTMLDivElement
  private sig = ''

  constructor(
    private readonly tips: TipLayer,
    private readonly pick: (civ: number) => void,
  ) {
    this.root = element('div', 'card-civ-rel')
    this.root.setAttribute('role', 'group')
    this.root.setAttribute('aria-label', CARD_TEXT.neighbours)
    this.root.hidden = true
  }

  show(relations: readonly CivRelation[]): void {
    const sig = relations.map((r) => `${r.civ}${r.hue}${r.crest}${r.word}`).join('|')
    if (sig === this.sig) {
      return
    }
    this.sig = sig
    this.root.hidden = relations.length === 0
    const mark = cardSprite(iconUrl('contact'))
    mark.setAttribute('aria-hidden', 'true')
    this.root.replaceChildren(mark, ...relations.map((r) => this.shield(r)))
  }

  private shield(r: CivRelation): HTMLButtonElement {
    const node = element('button', 'btn sys-shield is-other')
    node.type = 'button'
    node.style.setProperty('--civ-hue', r.hue)
    const emblem = element('span', 'civ-emblem')
    artBox(emblem, EMBLEM_LARGE[0], EMBLEM_LARGE[1])
    emblem.style.backgroundImage = r.crest === '' ? '' : `url(${r.crest})`
    node.append(emblem)
    node.dataset.tip = neighbourTip(r.word, r.name)
    node.setAttribute('aria-label', node.dataset.tip)
    attachElementTip(this.tips, node)
    node.addEventListener('click', () => this.pick(r.civ))
    return node
  }
}
