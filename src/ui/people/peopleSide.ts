import { cardIconUrl } from '../cardIcons'
import type { CardDom } from '../infoCardDom'
import type { BodySide } from './peopleMore'

/* The card of what is selected, as the people's card sees it (LB-147): whether it is open and for which place, the people that live or lived there (-1 for none), and whether the player has their side open. */
export interface PeopleSide {
  readonly isOpen: boolean
  readonly place: string
  readonly civ: number
  readonly open: boolean
  readonly body: BodySide | null
  /* The player turned from one side to the other. */
  onTurn: () => void
  turnTo(side: 'main' | 'civ'): void
}

export class PeopleSideOf implements PeopleSide {
  onTurn: () => void = () => {}

  constructor(
    private readonly dom: CardDom,
    private readonly nameOf: () => string,
  ) {
    dom.frame.onTurn = () => this.onTurn()
  }

  get isOpen(): boolean {
    return this.dom.root.isConnected
  }

  get place(): string {
    return this.isOpen ? this.dom.frame.tabs.place : ''
  }

  get civ(): number {
    return this.isOpen ? (this.dom.frame.people?.civ ?? -1) : -1
  }

  get open(): boolean {
    return this.isOpen && this.dom.frame.tabs.current === 'civ'
  }

  get body(): BodySide | null {
    return this.isOpen ? { picture: cardIconUrl(this.dom.frame.kind ?? 'star'), name: this.nameOf() } : null
  }

  turnTo(side: 'main' | 'civ'): void {
    this.dom.frame.tabs.open(side)
  }
}
