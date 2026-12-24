import { element, setText } from './dom'
import { RARE_KIND_WORDS, type RareKind } from './rareKinds.constants'
import { RarePicture } from './rarePicture'
import { RARE_ART } from './rareTile.constants'

/* What one tile tells: how many there are now, which of them it is at (from 1; 0 when none was visited). */
export interface RareTileView {
  kind: RareKind
  count: number
  at: number
}

export function countText({ at, count }: Pick<RareTileView, 'at' | 'count'>): string {
  return at > 0 ? `${at}/${count}` : String(count)
}

/* One kind of rare thing in the finder: its picture, how many there are, its name (LB-144). */
export class RareTile {
  readonly button: HTMLButtonElement
  readonly picture = new RarePicture(RARE_ART)
  private readonly count = element('span', 'rare-count')

  constructor(readonly kind: RareKind, onPick: (kind: RareKind) => void, onPoint: (kind: RareKind | null) => void) {
    const words = RARE_KIND_WORDS[kind]
    this.button = element('button', 'rare-tile')
    this.button.type = 'button'
    this.button.tabIndex = -1
    this.button.setAttribute('role', 'option')
    this.button.dataset.kind = kind
    this.button.setAttribute('aria-description', words.tip)
    this.button.append(this.picture.node, element('span', 'rare-name', words.tile), this.count)
    this.button.addEventListener('click', () => {
      onPick(kind)
    })
    this.button.addEventListener('pointerenter', () => onPoint(kind))
    this.button.addEventListener('pointerleave', () => onPoint(null))
  }

  update(view: RareTileView): void {
    setText(this.count, countText(view))
    this.button.setAttribute('aria-label', `${RARE_KIND_WORDS[this.kind].tile} ${countText(view)}`)
    this.button.classList.toggle('is-on', view.at > 0)
    this.button.setAttribute('aria-selected', String(view.at > 0))
  }
}
