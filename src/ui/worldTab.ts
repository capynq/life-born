import { BAND_W, drawBand, drawTemp, TEMP_W } from './cardPictures'
import { cardIconUrl } from './cardIcons'
import { CardLadder } from './cardLadder'
import { artBox, SPRITE_ART } from './cardUnit'
import { element } from './dom'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'
import type { ElemFact, LadderFacts, WorldPicture } from './worldFacts'

/* The World tab's picture block (LB-124 card): the orbit strip, the warmth bar with water, air and ice, and the life ladder. Each part redraws only when its own facts change; every picture has a hover and focus tip in plain words. */

function tipped(tips: TipLayer, node: HTMLElement, label: string): void {
  node.tabIndex = 0
  node.setAttribute('role', 'img')
  node.setAttribute('aria-label', label)
  node.dataset.tip = label
  attachElementTip(tips, node)
}

function retip(tips: TipLayer, node: HTMLElement, text: string): void {
  if (node.dataset.tip !== text) {
    node.dataset.tip = text
    node.setAttribute('aria-label', text)
    refreshElementTip(tips, node)
  }
}

export class WorldPictures {
  readonly root: HTMLDivElement
  private readonly band: HTMLCanvasElement
  private readonly temp: HTMLCanvasElement
  private readonly elems: HTMLSpanElement[]
  private readonly ladder: CardLadder
  private readonly mark: HTMLSpanElement
  private keys = { band: '', temp: '', elems: '', ladder: '' }

  constructor(private readonly tips: TipLayer) {
    this.root = element('div', 'card-world')
    this.root.hidden = true
    this.band = element('canvas', 'card-orbit')
    tipped(tips, this.band, 'Its orbit')
    const row = element('div', 'card-elems card-row')
    this.temp = element('canvas', 'card-temp')
    tipped(tips, this.temp, 'Warmth')
    this.elems = ['water', 'air', 'ice'].map((name) => {
      const node = element('span', 'card-pic')
      artBox(node, SPRITE_ART)
      tipped(tips, node, name)
      return node
    })
    row.append(this.temp, ...this.elems)
    this.ladder = new CardLadder(tips, 'card-ladder', 'Life here')
    this.mark = element('span', 'card-pic card-step-mark')
    artBox(this.mark, SPRITE_ART)
    tipped(tips, this.mark, '')
    this.root.append(this.band, row, this.ladder.root)
  }

  show(p: WorldPicture | null): void {
    this.root.hidden = p === null
    if (p === null) {
      return
    }
    const b = p.band
    const bandKey = [b.inner, b.outer, b.frost, b.at].map((v) => Math.round(v * (BAND_W - 1))).join(',') + `|${Math.round(b.tone * 16)}|${b.cls}`
    if (bandKey !== this.keys.band) {
      this.keys.band = bandKey
      drawBand(this.band, b)
    }
    retip(this.tips, this.band, b.tip)
    const tempKey = String(Math.round(p.temp.at * (TEMP_W - 1)))
    if (tempKey !== this.keys.temp) {
      this.keys.temp = tempKey
      drawTemp(this.temp, p.temp)
    }
    retip(this.tips, this.temp, p.temp.tip)
    this.showElems(p.elems)
    this.showLadder(p.ladder)
  }

  private showElems(elems: readonly ElemFact[]): void {
    const key = elems.map((e) => `${e.icon}${e.on ? 1 : 0}${e.tip}`).join('|')
    if (key === this.keys.elems) {
      return
    }
    this.keys.elems = key
    elems.forEach((e, k) => {
      const node = this.elems[k]
      node.style.backgroundImage = `url(${cardIconUrl(e.icon, !e.on)})`
      node.classList.toggle('is-off', !e.on)
      retip(this.tips, node, e.tip)
    })
  }

  private showLadder(ladder: LadderFacts | null): void {
    this.ladder.root.hidden = ladder === null
    if (ladder === null) {
      return
    }
    this.ladder.root.setAttribute('aria-label', ladder.tip)
    this.ladder.show(
      ladder.steps.map((step) => ({ icon: cardIconUrl(step.icon, step.state === 'off'), state: step.state, tip: step.state === 'now' ? `${step.tip}. ${ladder.tip}` : step.tip })),
      ladder.mark === null ? null : this.mark,
    )
    this.mark.hidden = ladder.mark === null
    if (ladder.mark !== null) {
      this.mark.style.backgroundImage = `url(${cardIconUrl(ladder.mark.icon)})`
      retip(this.tips, this.mark, ladder.mark.tip)
    }
  }
}
