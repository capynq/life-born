import { element } from './dom'

/* Which side of the card is open (LB-124 card, LB-135): the body's own, or its people's, which is there only while a civilisation lives or lived there. A new selection opens on the body's own side, unless the jump came from the civilisation rail or J (`requestCiv`), which opens the people's; a side the player picks stays while the selection does. The keys that switch it are in the row of pictures (systemRow.ts). */

export type CardTab = 'main' | 'civ'

const INTENT_MS = 4000

export class CardTabs {
  readonly mainPane: HTMLDivElement
  private tab: CardTab = 'main'
  private key = ''
  private hasCiv = false
  private want: { sys: number; planet: number | null; at: number } | null = null

  constructor(private readonly onChange: (tab: CardTab) => void) {
    this.mainPane = element('div', 'card-pane')
  }

  /* Which place the card is for, '' for none. */
  get place(): string {
    return this.key
  }

  get current(): CardTab {
    return this.hasCiv ? this.tab : 'main'
  }

  /* The next card for this place (a planet slot, or the star itself for null) opens on its people. */
  requestCiv(sys: number, planet: number | null, at: number = performance.now()): void {
    this.want = { sys, planet, at }
  }

  /* Each tick the card names its selection, its place and whether it has a civilisation; returns the side to show. */
  sync(key: string, sys: number, planet: number | null, hasCiv: boolean, now: number = performance.now()): CardTab {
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
    this.hasCiv = hasCiv
    return this.current
  }

  /* No card shown: the next selection starts fresh. */
  reset(): void {
    this.key = ''
  }

  open(tab: CardTab): void {
    if (!this.hasCiv || tab === this.tab) {
      return
    }
    this.tab = tab
    this.onChange(tab)
  }
}
