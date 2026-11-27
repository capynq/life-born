import { artBox, SPRITE_ART } from './cardUnit'
import { EMBLEM_SMALL } from './civIcons'
import { element } from './dom'

/* The card's tab row (LB-124 card): the body's own tab (World for a planet, Star, Galaxy and so on) and Civilisation, shown only when a civilisation lives or lived there, so a card with one tab has no row. It owns which tab is open: a new selection opens on the body's own tab, unless the jump came from the civilisation rail or J (`requestCiv`), which opens Civilisation; a tab the player picks stays while the selection does. Arrow keys, Home and End move along the row once it has focus, and are kept from the map's arrow pan. */

export type CardTab = 'main' | 'civ'

export interface TabLabels {
  main: string
  mainIcon: string
  civ: string
  civIcon: string
  civHue: string
}

const INTENT_MS = 4000

export class CardTabs {
  readonly row: HTMLDivElement
  readonly mainPane: HTMLDivElement
  readonly civPane: HTMLDivElement
  private readonly mainButton: HTMLButtonElement
  private readonly civButton: HTMLButtonElement
  private tab: CardTab = 'main'
  private key = ''
  private hasCiv = false
  private labels = ''
  private want: { sys: number; planet: number | null; at: number } | null = null

  constructor(private readonly onChange: (tab: CardTab) => void) {
    this.row = element('div', 'card-tabs')
    this.row.setAttribute('role', 'tablist')
    this.row.hidden = true
    this.mainPane = element('div', 'card-pane')
    this.civPane = element('div', 'card-pane card-civ-pane')
    this.civPane.hidden = true
    this.mainButton = this.button('main', this.mainPane)
    this.civButton = this.button('civ', this.civPane)
    this.row.append(this.mainButton, this.civButton)
    this.row.addEventListener('keydown', (event) => this.onKey(event))
  }

  get current(): CardTab {
    return this.tab
  }

  /* The next card for this place (a planet slot, or the star itself for null) opens on Civilisation. */
  requestCiv(sys: number, planet: number | null, at: number = performance.now()): void {
    this.want = { sys, planet, at }
  }

  /* Each tick the card names its selection, its place and whether it has a civilisation; returns the tab to show. */
  sync(key: string, sys: number, planet: number | null, hasCiv: boolean, labels: TabLabels | null, now: number = performance.now()): CardTab {
    const want = this.want
    if (want !== null && now - want.at > INTENT_MS) {
      this.want = null
    }
    if (key !== this.key) {
      this.key = key
      this.tab = 'main'
    }
    if (this.want !== null && this.want.sys === sys && this.want.planet === planet) {
      this.want = null
      this.tab = 'civ'
    }
    this.hasCiv = hasCiv && labels !== null
    this.row.hidden = !this.hasCiv
    if (labels !== null) {
      this.label(labels)
    }
    this.apply(this.hasCiv ? this.tab : 'main')
    return this.hasCiv ? this.tab : 'main'
  }

  /* No card shown: the next selection starts fresh. */
  reset(): void {
    this.key = ''
  }

  private select(tab: CardTab, focus: boolean): void {
    if (!this.hasCiv) {
      return
    }
    if (focus) {
      this.buttonOf(tab).focus()
    }
    if (tab === this.tab) {
      return
    }
    this.tab = tab
    this.apply(tab)
    this.onChange(tab)
  }

  private buttonOf(tab: CardTab): HTMLButtonElement {
    return tab === 'main' ? this.mainButton : this.civButton
  }

  private apply(tab: CardTab): void {
    const civ = tab === 'civ'
    this.mainPane.hidden = civ
    this.civPane.hidden = !civ
    this.mainButton.setAttribute('aria-selected', String(!civ))
    this.civButton.setAttribute('aria-selected', String(civ))
    this.mainButton.tabIndex = civ ? -1 : 0
    this.civButton.tabIndex = civ ? 0 : -1
  }

  private label(l: TabLabels): void {
    const sig = `${l.main}|${l.mainIcon}|${l.civ}|${l.civIcon}|${l.civHue}`
    if (sig === this.labels) {
      return
    }
    this.labels = sig
    this.fill(this.mainButton, l.main, l.mainIcon, SPRITE_ART, SPRITE_ART)
    this.fill(this.civButton, l.civ, l.civIcon, EMBLEM_SMALL[0], EMBLEM_SMALL[1])
    this.civButton.style.setProperty('--civ-hue', l.civHue)
  }

  private fill(button: HTMLButtonElement, word: string, icon: string, w: number, h: number): void {
    const pic = element('span', 'card-tab-icon')
    artBox(pic, w, h)
    pic.style.backgroundImage = icon === '' ? '' : `url(${icon})`
    button.replaceChildren(pic, element('span', 'card-tab-word', word))
  }

  private button(tab: CardTab, pane: HTMLDivElement): HTMLButtonElement {
    const b = element('button', 'card-tab')
    b.type = 'button'
    b.setAttribute('role', 'tab')
    b.id = `card-tab-${tab}`
    pane.id = `card-pane-${tab}`
    pane.setAttribute('role', 'tabpanel')
    pane.setAttribute('aria-labelledby', b.id)
    b.setAttribute('aria-controls', pane.id)
    b.addEventListener('click', () => this.select(tab, true))
    return b
  }

  private onKey(event: KeyboardEvent): void {
    const next = event.key === 'ArrowLeft' || event.key === 'Home' ? 'main' : event.key === 'ArrowRight' || event.key === 'End' ? 'civ' : null
    if (next === null && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    if (next !== null) {
      this.select(next, true)
    }
  }
}
