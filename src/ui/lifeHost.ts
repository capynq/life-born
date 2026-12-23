import { cardIconUrl } from './cardIcons'
import { iconUrl } from './civIcons'
import type { CardDom } from './infoCardDom'
import type { LifeHost } from './lifeCard'
import type { OtherSide } from './lifeKeys'
import { bodySideTip, LIFE_TEXT } from './lifeText'

/* The card of what is selected, as the life line sees it (LB-135): a crown stands for the people's side, else the body's own picture. */
export class LifeHostOf implements LifeHost {
  constructor(
    private readonly dom: CardDom,
    private readonly nameOf: () => string,
  ) {}

  get isOpen(): boolean {
    return this.dom.root.isConnected
  }

  get ends(): HTMLElement {
    return this.dom.ends
  }

  get acts(): HTMLElement {
    return this.dom.acts.root
  }

  get peopleShown(): number {
    return this.dom.frame.people?.civ ?? -1
  }

  sideKey(): OtherSide {
    const { frame } = this.dom
    return frame.people !== null && frame.tabs.current === 'civ' ? { url: iconUrl('crown'), tip: LIFE_TEXT.holdings } : { url: cardIconUrl(frame.kind ?? 'star'), tip: bodySideTip(this.nameOf()) }
  }
}
