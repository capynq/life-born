import type { WorldView } from '../render/worldPaint'
import { artBox, SPRITE_ART } from './artUnit'
import { cardIconUrl, type CardIcon } from './cardIcons'
import { element, setText } from './dom'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'

/* A home world's one row on the World tab (LB-124 W4): the view picker (Countries, Cities, Natural) and, beside it, the world's counts as pictures (countries, cities, ruins, and a war mark between the two fighting countries' colours). Until the world has a map, or when it has none yet, a short note with a picture takes the counts' place. */
export interface HomeWorldCard {
  view: WorldView
  views: readonly WorldView[]
  pick(view: WorldView): void
  ready: boolean
  countries: number
  cities: number
  ruins: number
  wars: number
  war: [string, string] | null
  ended: boolean
  note: string | null
  largest: { name: string; hex: string }[]
}

const VIEW_ICON: Record<WorldView, CardIcon> = { countries: 'countries', cities: 'cities', natural: 'world' }
const VIEW_TIP: Record<WorldView, string> = {
  countries: 'Countries: who holds which land, with a crown on each capital and red lines where they fight',
  cities: 'Cities: the towns by size and age, the roads and sea lanes, and the lights at night',
  natural: 'Natural: the world as it is, with only its night lights',
}

function pic(icon: CardIcon): HTMLSpanElement {
  const node = element('span', 'card-pic world-pic')
  artBox(node, SPRITE_ART)
  node.style.backgroundImage = `url(${cardIconUrl(icon)})`
  return node
}

function retip(tips: TipLayer, node: HTMLElement, text: string): void {
  if (node.dataset.tip !== text) {
    node.dataset.tip = text
    node.setAttribute('aria-label', text)
    refreshElementTip(tips, node)
  }
}

interface Count {
  node: HTMLSpanElement
  num: HTMLSpanElement
}

export class WorldBar {
  readonly root: HTMLDivElement
  private readonly buttons = new Map<WorldView, HTMLButtonElement>()
  private readonly counts: HTMLSpanElement
  private readonly countries: Count
  private readonly cities: Count
  private readonly ruins: Count
  private readonly war: HTMLSpanElement
  private readonly sides: [HTMLSpanElement, HTMLSpanElement]
  private readonly note: HTMLSpanElement
  private readonly noteText: HTMLSpanElement
  private shown: HomeWorldCard | null = null
  private key = ''

  constructor(private readonly tips: TipLayer) {
    this.root = element('div', 'card-row world-bar')
    this.root.hidden = true
    const group = element('span', 'world-views')
    group.setAttribute('role', 'group')
    group.setAttribute('aria-label', 'How the globe shows this world')
    for (const view of ['countries', 'cities', 'natural'] as const) {
      const button = element('button', 'world-view')
      button.type = 'button'
      button.dataset.view = view
      button.append(pic(VIEW_ICON[view]))
      button.dataset.tip = VIEW_TIP[view]
      button.setAttribute('aria-label', VIEW_TIP[view])
      button.addEventListener('click', () => {
        this.shown?.pick(view)
        this.press(view)
      })
      attachElementTip(tips, button)
      this.buttons.set(view, button)
      group.append(button)
    }
    this.counts = element('span', 'world-counts')
    this.countries = this.count('countries')
    this.cities = this.count('cities')
    this.ruins = this.count('ruins')
    this.war = element('span', 'world-count world-war')
    this.war.tabIndex = 0
    this.war.setAttribute('role', 'img')
    this.sides = [element('span', 'world-side'), element('span', 'world-side')]
    artBox(this.sides[0], 3, 9)
    artBox(this.sides[1], 3, 9)
    this.war.append(this.sides[0], pic('war'), this.sides[1])
    attachElementTip(tips, this.war)
    this.counts.append(this.countries.node, this.cities.node, this.ruins.node, this.war)
    this.note = element('span', 'world-note')
    this.note.tabIndex = 0
    this.note.setAttribute('role', 'img')
    this.noteText = element('span', 'world-note-text')
    this.note.append(pic('minds'), this.noteText)
    attachElementTip(tips, this.note)
    this.root.append(group, this.counts, this.note)
  }

  private count(icon: CardIcon): Count {
    const node = element('span', 'world-count')
    node.tabIndex = 0
    node.setAttribute('role', 'img')
    const num = element('span', 'world-num')
    node.append(pic(icon), num)
    attachElementTip(this.tips, node)
    return { node, num }
  }

  private press(view: WorldView): void {
    for (const [v, button] of this.buttons) {
      button.setAttribute('aria-pressed', String(v === view))
      button.classList.toggle('is-on', v === view)
    }
  }

  show(card: HomeWorldCard | null): void {
    this.shown = card
    this.root.hidden = card === null
    if (card === null) {
      return
    }
    const key = [card.view, card.ready, card.countries, card.cities, card.ruins, card.wars, card.war?.join(','), card.ended, card.note, card.largest.map((c) => c.name).join('|')].join(';')
    if (key === this.key) {
      return
    }
    this.key = key
    this.press(card.view)
    const empty = card.note !== null
    this.counts.hidden = empty
    this.note.hidden = !empty
    if (empty) {
      setText(this.noteText, card.note ?? '')
      retip(this.tips, this.note, card.note ?? '')
      return
    }
    const largest = card.largest.length === 0 ? '' : `: ${card.largest.map((c) => c.name).join(', ')}${card.countries > card.largest.length ? ' and more' : ''}`
    this.setCount(this.countries, card.countries, `${card.countries} ${card.countries === 1 ? 'country' : 'countries'}${largest}`)
    this.setCount(this.cities, card.cities, `${card.cities} ${card.cities === 1 ? 'city' : 'cities'}${card.ended ? ' still standing' : ''}`)
    this.setCount(this.ruins, card.ruins, `${card.ruins} ${card.ruins === 1 ? 'ruin' : 'ruins'} of fallen towns`)
    this.countries.node.hidden = card.countries === 0 && card.ended
    this.cities.node.hidden = card.cities === 0 && card.ended
    this.ruins.node.hidden = card.ruins === 0
    this.war.hidden = card.wars === 0
    if (card.wars > 0) {
      this.sides[0].style.background = card.war?.[0] ?? 'transparent'
      this.sides[1].style.background = card.war?.[1] ?? 'transparent'
      retip(this.tips, this.war, card.wars === 1 ? 'A war is being fought: its front is drawn in red, and a cross marks where it is fought' : `${card.wars} wars are being fought: their fronts are drawn in red, and a cross marks where each is fought`)
    }
  }

  private setCount(c: Count, n: number, tip: string): void {
    setText(c.num, String(n))
    retip(this.tips, c.node, tip)
  }
}
