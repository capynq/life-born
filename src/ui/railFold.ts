import { element } from './dom'
import { iconSvg } from './icons'
import { RAIL_ICON } from './rail.constants'
import { FOLD_TIP, NO_ROOM_TIP, UNFOLD_TIP } from './railText'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

/* The rail's foot (LB-135): the slim key that folds the list away and brings it back. */
export class RailFold {
  readonly root: HTMLButtonElement
  private tips: TipLayer | null = null

  constructor(toggle: () => void) {
    this.root = element('button', 'civ-rail-fold')
    this.root.type = 'button'
    this.root.innerHTML = iconSvg(RAIL_ICON.fold)
    this.root.addEventListener('click', toggle)
  }

  setTips(tips: TipLayer): void {
    this.tips = tips
    attachElementTip(tips, this.root)
  }

  /* Cramped: the list is folded for want of room, so the key waits and says why. */
  render(open: boolean, cramped: boolean): void {
    const tip = cramped ? NO_ROOM_TIP : open ? FOLD_TIP : UNFOLD_TIP
    if (this.root.dataset.tip === tip) {
      return
    }
    this.root.setAttribute('aria-disabled', String(cramped))
    this.root.dataset.tip = tip
    this.root.setAttribute('aria-label', tip)
    this.root.setAttribute('aria-expanded', String(open && !cramped))
    if (this.tips !== null) {
      refreshElementTip(this.tips, this.root)
    }
  }
}
