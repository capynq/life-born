import { BAND_W, drawBand, drawTemp, TEMP_W } from './cardPictures'
import { cardIconUrl } from './cardIcons'
import { CardLadder } from './cardLadder'
import { artBox, SPRITE_ART } from './artUnit'
import { element, setText } from './dom'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'
import type { ElemFact, LadderFacts, WorldPicture } from './worldFacts'
import { WorldBar, type HomeWorldCard } from './worldBar'

/* A world's pictures on the card (LB-124 card, LB-135): `root` is the column with the orbit strip over the warmth bar with water, air and ice; `life` holds a home world's row of views and counts (W4), or the life ladder, which a home world folds away (its minds are on the people's side). Each part redraws only when its own facts change; every picture has a hover and focus tip in plain words. */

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
  readonly life: HTMLDivElement
  private readonly band: HTMLCanvasElement
  private readonly row: HTMLDivElement
  private readonly temp: HTMLCanvasElement
  private readonly kelvin: HTMLSpanElement
  private readonly elems: HTMLSpanElement[]
  private readonly ladder: CardLadder
  private readonly mark: HTMLSpanElement
  private keys = { band: '', temp: '', elems: '', ladder: '' }
  readonly home: WorldBar
  private homeOn = false
  private ladderShown = false

  constructor(private readonly tips: TipLayer) {
    this.root = element('div', 'card-world')
    this.root.hidden = true
    this.band = element('canvas', 'card-orbit')
    tipped(tips, this.band, 'Its orbit')
    const row = element('div', 'card-elems card-row')
    this.row = row
    this.temp = element('canvas', 'card-temp')
    tipped(tips, this.temp, 'Warmth')
    this.elems = ['water', 'air', 'ice'].map((name) => {
      const node = element('span', 'card-pic')
      artBox(node, SPRITE_ART)
      tipped(tips, node, name)
      return node
    })
    this.kelvin = element('span', 'card-kelvin')
    row.append(this.temp, this.kelvin, ...this.elems)
    this.ladder = new CardLadder(tips, 'card-ladder', 'Life here')
    this.mark = element('span', 'card-pic card-step-mark')
    artBox(this.mark, SPRITE_ART)
    tipped(tips, this.mark, '')
    this.home = new WorldBar(tips)
    this.root.append(this.band, row)
    this.life = element('div', 'card-life')
    this.life.hidden = true
    this.life.append(this.home.root, this.ladder.root)
  }

  showHome(card: HomeWorldCard | null): void {
    this.home.show(card)
    this.homeOn = card !== null
    this.ladder.root.hidden = !this.ladderShown || this.homeOn
  }

  /* Whether the life ladder takes the top of the column. */
  get laddered(): boolean {
    return !this.life.hidden && this.ladderShown && !this.homeOn
  }

  /* `orbitOnly` for a moon: it shares its world's orbit, not its air or warmth. */
  show(p: WorldPicture | null, orbitOnly = false): void {
    this.root.hidden = p === null
    this.life.hidden = p === null || orbitOnly
    this.row.hidden = orbitOnly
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
    if (orbitOnly) {
      return
    }
    const tempKey = String(Math.round(p.temp.at * (TEMP_W - 1)))
    if (tempKey !== this.keys.temp) {
      this.keys.temp = tempKey
      drawTemp(this.temp, p.temp)
    }
    retip(this.tips, this.temp, p.temp.tip)
    setText(this.kelvin, `${Math.round(p.temp.k)} K`)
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
    this.ladderShown = ladder !== null
    this.ladder.root.hidden = ladder === null || this.homeOn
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
