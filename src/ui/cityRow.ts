import { element, setText } from './dom'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

/* The city the surface level shows (LB-133 step 5): its name as a title and one quiet line of facts under it (people, founded, who holds it; for a ruin when it fell and why). */
export interface CityCardView {
  name: string
  facts: string
  tip: string
  /* The colour of the country holding it (LB-133): a taken city shows its new holder at once. */
  hex?: string
}

export class CityRow {
  readonly root: HTMLDivElement
  private readonly name: HTMLSpanElement
  private readonly flag: HTMLSpanElement
  private readonly facts: HTMLSpanElement
  private sig = ''

  constructor(private readonly tips: TipLayer | null) {
    this.root = element('div', 'line card-city')
    this.root.hidden = true
    this.name = element('span', 'card-city-name')
    this.flag = element('span', 'card-city-flag')
    this.flag.setAttribute('aria-hidden', 'true')
    this.facts = element('span', 'card-city-facts')
    const head = element('span', 'card-city-head')
    head.append(this.flag, this.name)
    this.root.append(head, this.facts)
    if (tips !== null) {
      attachElementTip(tips, this.root, false)
    }
  }

  show(view: CityCardView | null): void {
    this.root.hidden = view === null
    if (view === null) {
      return
    }
    const sig = `${view.name}|${view.facts}|${view.tip}|${view.hex ?? ''}`
    if (sig === this.sig) {
      return
    }
    this.sig = sig
    setText(this.name, view.name)
    this.flag.hidden = view.hex === undefined
    this.flag.style.background = view.hex ?? ''
    setText(this.facts, view.facts)
    this.root.dataset.tip = view.tip
    if (this.tips !== null) {
      refreshElementTip(this.tips, this.root)
    }
  }
}
