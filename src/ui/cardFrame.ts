import { artBox, SPRITE_ART } from './artUnit'
import { cardIconUrl, type CardIcon } from './cardIcons'
import { CARD_TEXT } from './cardText'
import { CardTabs, type CardTab } from './cardTabs'
import { CivPortrait } from './civPortrait'
import type { CivTabView } from './civTab'
import { element } from './dom'
import { guideButton, setGuide } from './guideButton'
import { cardGuideOf } from './guides'
import { HandBar, type HandAction, type HandBarView } from './handBar'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'
import { WorldPictures } from './worldTab'

/* What the card's two sides share (LB-124 card, LB-135): which side is open, the [?] on its corner that follows it and the kind of body, the world's pictures, the hand and the portrait of its people. The card phase names the place each tick; the frame decides the side. The people's side is a card of its own that stands over this one (peopleCard.ts). */

export interface CardPlace {
  key: string
  sys: number
  planet: number | null
}

export class CardFrame {
  readonly tabs: CardTabs
  readonly world: WorldPictures
  readonly hand: HandBar
  /* A small hand by the title of a world your hand changed; its tip says how. */
  readonly handMark: HTMLSpanElement
  readonly guide: HTMLButtonElement
  private readonly portrait = new CivPortrait()
  private icon: CardIcon | null = null
  private shown: CivTabView | null = null
  private cleared = false
  private side: CardTab = 'main'
  /* The people's side opened or closed. */
  onTurn: () => void = () => {}

  constructor(
    private readonly tips: TipLayer,
    onTab: (tab: CardTab) => void,
    private readonly act: (action: HandAction) => void = () => {},
  ) {
    this.tabs = new CardTabs((tab) => {
      this.turnTo(tab)
      this.syncGuide()
      onTab(tab)
    })
    this.world = new WorldPictures(tips)
    this.hand = new HandBar(tips, this.act)
    this.handMark = element('span', 'card-pic card-hand-mark')
    artBox(this.handMark, SPRITE_ART)
    this.handMark.style.backgroundImage = `url(${cardIconUrl('hand')})`
    this.handMark.tabIndex = 0
    this.handMark.setAttribute('role', 'img')
    this.handMark.hidden = true
    attachElementTip(tips, this.handMark)
    const { face } = this
    face.addEventListener('click', () => this.tabs.open('civ'))
    face.addEventListener('keydown', (event) => {
      if (event.target === face && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault()
        event.stopPropagation()
        this.tabs.open('civ')
      }
    })
    face.dataset.tip = CARD_TEXT.portraitOfPeople
    face.setAttribute('role', 'button')
    face.setAttribute('aria-label', CARD_TEXT.portraitOfPeople)
    face.tabIndex = 0
    attachElementTip(tips, face)
    this.guide = guideButton('star', true)
  }

  /* The portrait of its people: a home world's close-up shows it, and it opens their side. */
  get face(): HTMLElement {
    return this.portrait.root
  }

  /* The kind of body shown, as its picture. */
  get kind(): CardIcon | null {
    return this.icon
  }

  /* The people of the place shown, or null. */
  get people(): CivTabView | null {
    return this.shown
  }

  /* The hand and the mark of the world shown; null for any other card. */
  setHand(bar: HandBarView | null, mark: string | null): void {
    this.hand.show(bar)
    this.handMark.hidden = mark === null
    if (mark !== null && this.handMark.dataset.tip !== mark) {
      this.handMark.dataset.tip = mark
      this.handMark.setAttribute('aria-label', mark)
      refreshElementTip(this.tips, this.handMark)
    }
  }

  setKind(icon: CardIcon | null): void {
    if (icon !== this.icon) {
      this.icon = icon
      this.syncGuide()
    }
  }

  /* The place shown and its civ, if any; `faced` while the people's portrait stands in for the world's. Returns the open side. */
  place(place: CardPlace | null, civ: CivTabView | null, faced = false): CardTab {
    if (place === null) {
      if (!this.cleared) {
        this.cleared = true
        this.shown = null
        this.tabs.reset()
        this.tabs.sync('', -1, null, false)
        this.syncGuide()
      }
      return 'main'
    }
    this.cleared = false
    this.shown = civ
    const tab = this.tabs.sync(place.key, place.sys, place.planet, civ !== null)
    if (civ !== null && faced) {
      this.portrait.root.style.setProperty('--civ-hue', civ.hue)
      this.portrait.root.classList.toggle('is-ended', civ.ended)
      this.portrait.show(civ.civ, civ.name, civ.face ?? null, undefined, civ.paused)
    }
    this.turnTo(tab)
    this.syncGuide()
    return tab
  }

  /* A power's preview belongs to the world's side: turning to its people closes it. */
  private turnTo(tab: CardTab): void {
    if (tab !== this.side) {
      this.side = tab
      if (tab === 'civ' && this.hand.previewing) {
        this.act('cancel')
      }
      this.onTurn()
    }
  }

  private syncGuide(): void {
    setGuide(this.guide, cardGuideOf(this.icon))
  }
}
