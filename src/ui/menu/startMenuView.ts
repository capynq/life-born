import type { SaveIndexEntry } from '../../save/format'
import type { GameMode } from '../../save/boot'
import { element, iconButton, setText } from '../dom'
import { attachElementTip, createTipLayer } from '../tooltip'
import { KeptCard } from './keptCard'
import { hear, menuCard } from './menuCard'
import { EXPLORE_CARD, MENU_LABEL, MENU_TITLE, OPEN_FILE, STORY_CARD } from './menu.constants'
import type { CardSpot, KeptMore, MenuFace, MenuHands, MenuSpot } from './menu.types'
import { keptAt } from './menuSpots'
import { RoomCard } from './roomCard'

export interface StartMenuOptions {
  kept: readonly SaveIndexEntry[]
  isOpen: (mode: GameMode) => boolean
}

/* The start menu's elements: the stage behind, and over it one frame a card. */
export class StartMenuView {
  readonly canvas = element('canvas', 'menu-stage')
  private readonly root = element('div', 'menu')
  private readonly frame = element('div', 'menu-frame')
  private readonly head = element('div', 'menu-head')
  private readonly row = element('div', 'menu-kept')
  private readonly note = element('p', 'menu-note')
  private readonly file = iconButton('open', OPEN_FILE)
  private readonly modes: Record<GameMode, HTMLButtonElement>
  private readonly room: RoomCard
  private readonly kept: KeptCard[]
  /* The tips listen on the page itself, and stop with the menu. */
  private readonly life = new AbortController()

  constructor(parent: HTMLElement, options: StartMenuOptions, hands: MenuHands) {
    this.root.setAttribute('role', 'dialog')
    this.root.setAttribute('aria-label', MENU_LABEL)
    const tips = createTipLayer(this.root, this.life.signal)
    const story = menuCard('story', 'menu-mode', STORY_CARD.title, hands)
    const explore = menuCard('explore', 'menu-mode', EXPLORE_CARD.title, hands)
    explore.append(element('span', 'menu-card-line', EXPLORE_CARD.line))
    const open = options.isOpen('story')
    story.append(element('span', 'menu-card-line', open ? STORY_CARD.line : STORY_CARD.shut))
    if (!open) {
      story.setAttribute('aria-disabled', 'true')
    }
    this.modes = { story, explore }
    this.room = new RoomCard(options.kept, hands)
    this.room.show(null)
    this.kept = options.kept.map((entry, place) => new KeptCard(place, entry, hands, tips))
    this.file.dataset.tip = OPEN_FILE
    hear(this.file, 'file', hands)
    attachElementTip(tips, this.file)
    this.note.setAttribute('role', 'status')
    this.head.append(element('h1', 'menu-title', MENU_TITLE), this.note, this.file)
    const modes = element('div', 'menu-modes')
    modes.append(story, explore, this.room.node)
    this.frame.append(this.head, modes)
    if (this.kept.length > 0) {
      this.row.dataset.count = String(this.kept.length)
      this.row.append(...this.kept.map(({ node }) => node))
      this.frame.append(this.row)
    }
    this.root.append(this.canvas, this.frame)
    parent.append(this.root)
  }

  show({ spot, question, shut, chosen, states }: MenuFace): void {
    const { story, explore } = this.modes
    const asks = question !== null
    this.root.classList.toggle('is-chosen', chosen)
    this.frame.inert = shut
    this.head.inert = asks
    this.row.inert = asks
    story.inert = asks
    explore.inert = asks
    story.hidden = question?.mode === 'story'
    explore.hidden = question?.mode === 'explore'
    this.room.show(question)
    const at = keptAt(spot)?.place
    this.kept.forEach((kept, place) => {
      kept.show(states[place], !asks && place === at)
      kept.card.classList.toggle('is-going', place === question?.place)
    })
    story.classList.toggle('is-on', spot === 'story')
    explore.classList.toggle('is-on', spot === 'explore')
    const node = this.nodeOf(spot)
    if (!shut && document.activeElement !== node) {
      node.focus({ preventScroll: true })
    }
  }

  tell(place: number, more: KeptMore): void {
    this.kept[place].tell(more)
  }

  say(text: string): void {
    setText(this.note, text)
  }

  /* Where a card's picture belongs, in CSS pixels. A question stands where its mode's card stood. */
  boxOf(spot: CardSpot): DOMRect {
    const node = typeof spot === 'number' ? this.kept[spot].card : this.modes[spot].hidden ? this.room.node : this.modes[spot]
    return node.getBoundingClientRect()
  }

  /* The game stands behind: the stage goes, and no press is taken any more. */
  leave(): void {
    this.root.classList.add('is-leaving')
  }

  remove(): void {
    this.life.abort()
    this.root.remove()
  }

  private nodeOf(spot: MenuSpot): HTMLButtonElement {
    const at = keptAt(spot)
    if (at !== null) {
      const { card, tools } = this.kept[at.place]
      return at.tool === null ? card : tools[at.tool]
    }
    if (spot === 'begin' || spot === 'back') {
      return this.room[spot]
    }
    return spot === 'file' ? this.file : this.modes[spot as GameMode]
  }
}
