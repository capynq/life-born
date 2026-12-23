import { element, iconButton, setText } from './dom'
import { formatCount } from './describe'
import { RAIL_ICON } from './rail.constants'
import { civLine, COLOURS_TIP } from './railText'
import type { RailView } from './railTypes'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

/* The rail's head (LB-135): how many civilisations are alive, which a click visits one by one as J does, and the key that colours the map by civilisation. */
export class RailHead {
  readonly root: HTMLDivElement
  private readonly count: HTMLButtonElement
  private readonly colours: HTMLButtonElement
  private tips: TipLayer | null = null

  constructor(next: () => void, toggleView: () => void) {
    this.root = element('div', 'civ-rail-head')
    this.count = element('button', 'civ-rail-count')
    this.count.type = 'button'
    this.count.addEventListener('click', next)
    this.colours = iconButton(RAIL_ICON.colours, COLOURS_TIP, 'btn civ-view-btn')
    this.colours.dataset.tip = COLOURS_TIP
    this.colours.addEventListener('click', toggleView)
    this.root.append(this.count, this.colours)
  }

  setTips(tips: TipLayer): void {
    this.tips = tips
    attachElementTip(tips, this.count)
    attachElementTip(tips, this.colours)
  }

  render(view: RailView): void {
    setText(this.count, formatCount(view.count))
    const tip = `${civLine(view.count)}\n${view.countTip}`
    if (this.count.dataset.tip !== tip) {
      this.count.dataset.tip = tip
      this.count.setAttribute('aria-label', tip.replaceAll('\n', ', '))
      if (this.tips !== null) {
        refreshElementTip(this.tips, this.count)
      }
    }
    this.colours.setAttribute('aria-pressed', String(view.view))
  }
}
