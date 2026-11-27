import { cardIconUrl, type CardIcon } from './cardIcons'
import { CardTabs, type CardTab } from './cardTabs'
import { artBox, SPRITE_ART } from './cardUnit'
import { CivTab, type CivTabHandlers, type CivTabView } from './civTab'
import { element } from './dom'
import { guideButton, setGuide } from './guideButton'
import { HandBar, type HandAction, type HandBarView } from './handBar'
import { cardGuideOf } from './guides'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'
import { WorldPictures } from './worldTab'

/* The card's frame (LB-124 card): the kind picture in the title row, the [?] guide button that follows the open tab and the kind of body, the tab row, the World pictures in the body's own pane and the Civilisation pane. The card phase names the place each tick; the frame decides the tab and draws the panes. */

export interface CardPlace {
  key: string
  sys: number
  planet: number | null
  word: string
  icon: CardIcon
}

export class CardFrame {
  readonly tabs: CardTabs
  readonly world: WorldPictures
  readonly civ: CivTab
  readonly kindIcon: HTMLSpanElement
  readonly hand: HandBar
  /* A small hand by the title of a world your hand changed; its tip says how. */
  readonly handMark: HTMLSpanElement
  /* Holds the [?]: its guide follows the open tab and the kind of body. */
  readonly guideSlot: HTMLSpanElement
  private readonly guide: HTMLButtonElement
  private kind = ''
  private icon: CardIcon | null = null
  private shown: CivTabView | null = null
  private cleared = false

  constructor(
    private readonly tips: TipLayer,
    handlers: CivTabHandlers,
    onTab: (tab: CardTab) => void,
    hand: (action: HandAction) => void = () => {},
  ) {
    this.tabs = new CardTabs((tab) => {
      if (tab === 'civ' && this.shown !== null) {
        this.civ.show(this.shown)
      }
      this.syncGuide()
      onTab(tab)
    })
    this.world = new WorldPictures(tips)
    this.hand = new HandBar(tips, hand)
    this.world.root.append(this.hand.root)
    this.handMark = element('span', 'card-pic card-hand-mark')
    artBox(this.handMark, SPRITE_ART)
    this.handMark.style.backgroundImage = `url(${cardIconUrl('hand')})`
    this.handMark.tabIndex = 0
    this.handMark.setAttribute('role', 'img')
    this.handMark.hidden = true
    attachElementTip(tips, this.handMark)
    this.civ = new CivTab(tips, handlers)
    this.tabs.civPane.append(this.civ.root)
    this.kindIcon = element('span', 'civ-icon card-kind')
    artBox(this.kindIcon, SPRITE_ART)
    this.kindIcon.setAttribute('aria-hidden', 'true')
    this.kindIcon.hidden = true
    this.guideSlot = element('span', 'card-guide-slot')
    this.guide = guideButton('star')
    this.guideSlot.append(this.guide)
  }

  /* The hand row and mark of the world shown; null for any other card. */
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
    const key = icon ?? ''
    if (key === this.kind) {
      return
    }
    this.kind = key
    this.icon = icon
    this.syncGuide()
    this.kindIcon.hidden = icon === null
    this.kindIcon.style.backgroundImage = icon === null ? '' : `url(${cardIconUrl(icon)})`
  }

  /* The place shown and its civ, if any; returns the open tab. */
  place(place: CardPlace | null, civ: CivTabView | null): CardTab {
    if (place === null) {
      if (this.cleared) {
        return 'main'
      }
      this.cleared = true
      this.shown = null
      this.tabs.reset()
      const cleared = this.tabs.sync('', -1, null, false, null)
      this.syncGuide()
      return cleared
    }
    this.cleared = false
    const labels = civ === null ? null : { main: place.word, mainIcon: cardIconUrl(place.icon), civ: 'Civilisation', civIcon: civ.emblem, civHue: civ.hue }
    this.shown = civ
    const tab = this.tabs.sync(place.key, place.sys, place.planet, civ !== null, labels)
    if (civ !== null && tab === 'civ') {
      this.civ.show(civ)
    }
    this.syncGuide()
    return tab
  }

  private syncGuide(): void {
    setGuide(this.guide, cardGuideOf(this.tabs.current === 'civ' && this.shown !== null ? 'civ' : 'main', this.icon))
  }
}
