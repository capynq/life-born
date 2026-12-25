import { cardSprite } from '../cardSprite'
import { CivTab, type CivTabHandlers, type CivTabView } from '../civTab'
import { element, setText } from '../dom'
import { PEOPLE_TEXT } from './peopleText'
import { attachElementTip, refreshElementTip, type TipLayer } from '../tooltip'

/* The way to the card of the star or world they are shown at, with its own pin and bookmark. */
export interface BodySide {
  picture: string
  name: string
}

export interface PeopleMoreHandlers extends CivTabHandlers {
  body(): void
  turned(open: boolean): void
}

/* The panel behind "more" on the people's card (LB-147): what they hold, how rich and united they are, their turning points and neighbours, and the key to the card of their star. It stands above the card in #ui, so the card never grows, and stays open until its key is pressed again. */
export class PeopleMore {
  readonly root: HTMLDivElement
  private readonly sheet: CivTab
  private readonly body: HTMLButtonElement
  private readonly bodyName = element('span')
  private readonly bodyIcon = cardSprite()
  private open = false

  constructor(
    private readonly parent: HTMLElement,
    private readonly tips: TipLayer,
    private readonly h: PeopleMoreHandlers,
  ) {
    this.root = element('div', 'panel card-more people-more')
    this.root.id = 'people-more'
    this.body = element('button', 'btn-text people-body')
    this.body.type = 'button'
    this.body.append(this.bodyIcon, this.bodyName)
    attachElementTip(tips, this.body)
    this.body.addEventListener('click', () => h.body())
    this.sheet = new CivTab(tips, h)
    this.sheet.foot.append(this.body)
    this.root.append(this.sheet.root)
  }

  get isOpen(): boolean {
    return this.open
  }

  toggle(): void {
    this.open = !this.open
    this.h.turned(this.open)
  }

  hide(): void {
    this.root.remove()
  }

  show(people: CivTabView, side: BodySide | null): void {
    if (!this.open) {
      this.hide()
      return
    }
    this.sheet.show(people)
    this.body.hidden = side === null
    if (side !== null) {
      const words = `${PEOPLE_TEXT.body} ${side.name}`
      setText(this.bodyName, words)
      this.bodyIcon.style.backgroundImage = `url(${side.picture})`
      if (this.body.dataset.tip !== PEOPLE_TEXT.bodyTip) {
        this.body.dataset.tip = PEOPLE_TEXT.bodyTip
        refreshElementTip(this.tips, this.body)
      }
    }
    if (!this.root.isConnected) {
      this.parent.append(this.root)
    }
  }
}
