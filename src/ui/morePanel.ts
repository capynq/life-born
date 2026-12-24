import { CARD_TEXT } from './cardText'
import { element, setText } from './dom'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

export interface MoreRow {
  text: string
  tip: string
}

/* The panel behind the card's "more" key (LB-135): what the low card does not show, in columns above it. It stands beside the card in #ui, so the card never grows; it stays open from one place to the next until the key is pressed again. The open side (the body's or its people's) decides which of its two parts shows. */
export class MorePanel {
  readonly root: HTMLDivElement
  readonly main: HTMLDivElement
  private readonly list: HTMLDivElement
  private readonly rows: HTMLDivElement[] = []
  private open = false
  private has = false

  constructor(
    private readonly tips: TipLayer,
    readonly toggle: HTMLButtonElement,
    readonly civ: HTMLElement,
    extra: readonly HTMLElement[],
  ) {
    this.root = element('div', 'panel card-more')
    this.root.id = 'card-more'
    this.root.hidden = true
    this.list = element('div', 'card-more-list')
    this.main = element('div', 'card-more-main')
    this.main.append(this.list, ...extra)
    this.root.append(this.main, civ)
    toggle.setAttribute('aria-controls', this.root.id)
    toggle.addEventListener('click', () => {
      this.open = !this.open
      this.paint()
    })
    this.paint()
  }

  setRows(rows: readonly MoreRow[]): void {
    while (this.rows.length < rows.length) {
      const node = element('div', 'line')
      attachElementTip(this.tips, node)
      this.rows.push(node)
      this.list.append(node)
    }
    this.rows.forEach((node, k) => {
      const row = rows[k]
      node.hidden = row === undefined
      if (row === undefined) {
        return
      }
      setText(node, row.text)
      if ((node.dataset.tip ?? '') !== row.tip) {
        node.dataset.tip = row.tip
        node.tabIndex = row.tip === '' ? -1 : 0
        refreshElementTip(this.tips, node)
      }
    })
    this.list.hidden = rows.length === 0
  }

  get filled(): boolean {
    return !this.list.hidden
  }

  show(has: boolean, civSide: boolean): void {
    this.main.hidden = civSide
    this.civ.hidden = !civSide
    if (has !== this.has) {
      this.has = has
      this.paint()
    }
  }

  private paint(): void {
    const tip = this.open ? CARD_TEXT.less : CARD_TEXT.more
    this.toggle.hidden = !this.has
    this.toggle.setAttribute('aria-expanded', String(this.open))
    this.toggle.classList.toggle('is-open', this.open)
    this.toggle.dataset.tip = tip
    this.toggle.setAttribute('aria-label', tip)
    refreshElementTip(this.tips, this.toggle)
    this.root.hidden = !this.has || !this.open
  }
}
