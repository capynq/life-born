import { element, iconButton, setText } from './dom'
import { RARE_KIND_WORDS, type RareKind } from './rareKinds.constants'
import { RarePicture } from './rarePicture'
import { countText, type RareTileView } from './rareTile'
import { RARE_SMALL_ART, RARE_TEXT } from './rareTile.constants'
import { attachElementTip, type TipLayer } from './tooltip'

/* The finder folded to a bar while the player steps through one kind of rare thing (LB-144), so that the view is free. The arrows step while one of its buttons has the focus. */
export class RareStep {
  readonly node: HTMLElement
  private readonly unfold: HTMLButtonElement
  private readonly name = element('span', 'rare-step-name')
  private readonly count = element('span', 'rare-step-count')
  private readonly pictures = new Map<RareKind, RarePicture>()
  private kind: RareKind | null = null

  constructor(tips: TipLayer, onStep: (way: 1 | -1) => void, onUnfold: () => void) {
    this.node = element('div', 'rare-step')
    this.node.hidden = true
    this.unfold = element('button', 'rare-step-kind')
    this.unfold.type = 'button'
    this.unfold.dataset.tip = RARE_TEXT.unfold
    this.unfold.addEventListener('click', onUnfold)
    const back = iconButton('back', RARE_TEXT.back)
    const next = iconButton('next', RARE_TEXT.next)
    back.dataset.tip = RARE_TEXT.back
    next.dataset.tip = RARE_TEXT.next
    back.addEventListener('click', () => onStep(-1))
    next.addEventListener('click', () => onStep(1))
    for (const button of [this.unfold, back, next]) {
      attachElementTip(tips, button)
    }
    this.node.append(this.unfold, back, this.count, next)
    this.node.addEventListener('keydown', (event) => {
      const way = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
      if (way !== 0 && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
        event.preventDefault()
        event.stopPropagation()
        onStep(way)
      }
    })
  }

  update(view: RareTileView): void {
    let picture = this.pictures.get(view.kind)
    if (picture === undefined) {
      picture = new RarePicture(RARE_SMALL_ART)
      this.pictures.set(view.kind, picture)
    }
    if (this.kind !== view.kind) {
      this.kind = view.kind
      setText(this.name, RARE_KIND_WORDS[view.kind].tile)
      this.unfold.replaceChildren(picture.node, this.name)
    }
    setText(this.count, countText(view))
  }

  paint(draw: (picture: RarePicture) => void): void {
    const picture = this.kind === null ? undefined : this.pictures.get(this.kind)
    if (picture !== undefined) {
      draw(picture)
    }
  }
}
