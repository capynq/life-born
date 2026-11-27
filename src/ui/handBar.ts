import { drawGlobe, drawTempShift } from './cardPictures'
import { cardIconUrl, type CardIcon } from './cardIcons'
import { element, setText } from './dom'
import { BUDGET_TIP, POWER_NAME } from './handText'
import { attachElementTip, refreshElementTip, type TipLayer } from './tooltip'
import type { PlanetClass } from '../systems/types'

/* The World tab's hand row (LB-8 page), picture first: the sparks you hold, then one picture button per power with its cost in spark pips, then small marks for what your hand already did here. Pressing a power opens its preview under the row: the world before and after as pictures, a line where a picture cannot say it, the cost, Do it and Cancel. Built once; each part redraws only when its own view changes, so focus, tips and clicks survive the ticks. */

export type HandBarKey = 'comet' | 'shield' | 'warmer' | 'cooler'
export type HandAction = { press: HandBarKey } | 'confirm' | 'cancel'

export interface HandButtonView {
  key: HandBarKey
  cost: number
  off: boolean
  tip: string
  open: boolean
}

export interface HandChip {
  icon: CardIcon
  text: string
  tip: string
}

export type HandPic =
  | { kind: 'globe'; cls: PlanetClass | null; tip: string }
  | { kind: 'icon'; icon: CardIcon; dim?: boolean; tip: string }
  | { kind: 'arrow' }
  | { kind: 'temp'; from: number; to: number; tip: string }
  | { kind: 'text'; icon: CardIcon; text: string; tip: string }

export interface HandPreviewView {
  key: HandBarKey
  pics: HandPic[]
  lines: string[]
  civ: { emblem: string } | null
  cost: number
  can: boolean
  reason: string
  state: string
  busy: boolean
}

export interface HandBarView {
  budget: number
  buttons: HandButtonView[]
  chips: HandChip[]
  preview: HandPreviewView | null
}

const PIP_MAX = 4

function tipOn(tips: TipLayer, node: HTMLElement, text: string): void {
  if (node.dataset.tip !== text) {
    node.dataset.tip = text
    node.setAttribute('aria-label', text)
    refreshElementTip(tips, node)
  }
}

function pic(icon: CardIcon, dim = false): HTMLSpanElement {
  const node = element('span', 'card-pic hand-pic')
  node.style.backgroundImage = `url(${cardIconUrl(icon, dim)})`
  return node
}

function pips(cost: number): HTMLSpanElement {
  const box = element('span', 'hand-pips')
  if (cost > PIP_MAX) {
    box.append(pic('spark'), element('span', 'hand-num', String(cost)))
    return box
  }
  for (let k = 0; k < cost; k++) {
    box.append(element('span', 'hand-pip'))
  }
  return box
}

export class HandBar {
  readonly root: HTMLDivElement
  private readonly budget: HTMLSpanElement
  private readonly count: HTMLSpanElement
  private readonly buttons = new Map<HandBarKey, { node: HTMLButtonElement; cost: HTMLSpanElement }>()
  private readonly chips: HTMLSpanElement
  private readonly preview: HTMLDivElement
  private readonly pics: HTMLDivElement
  private readonly lines: HTMLDivElement
  private readonly cost: HTMLSpanElement
  private readonly doIt: HTMLButtonElement
  private readonly cancel: HTMLButtonElement
  private readonly state: HTMLSpanElement
  private keys = { budget: '', buttons: '', chips: '', pics: '', lines: '', foot: '' }

  constructor(
    private readonly tips: TipLayer,
    act: (action: HandAction) => void,
  ) {
    this.root = element('div', 'hand')
    this.root.hidden = true
    const row = element('div', 'hand-row')
    row.setAttribute('role', 'group')
    row.setAttribute('aria-label', 'Your hand')
    this.budget = element('span', 'hand-budget')
    this.budget.tabIndex = 0
    this.budget.setAttribute('role', 'img')
    this.count = element('span', 'hand-num')
    this.budget.append(pic('spark'), this.count)
    attachElementTip(tips, this.budget)
    row.append(this.budget)
    for (const key of ['comet', 'shield', 'warmer', 'cooler'] as const) {
      const node = element('button', 'hand-power')
      node.type = 'button'
      node.dataset.power = key
      const cost = element('span', 'hand-cost')
      node.append(pic(key), cost)
      node.addEventListener('click', () => {
        act({ press: key })
      })
      attachElementTip(tips, node)
      this.buttons.set(key, { node, cost })
      row.append(node)
    }
    this.chips = element('span', 'hand-chips')
    row.append(this.chips)
    this.preview = element('div', 'hand-preview')
    this.preview.hidden = true
    this.preview.setAttribute('role', 'region')
    this.preview.setAttribute('aria-live', 'polite')
    this.pics = element('div', 'hand-pics')
    this.lines = element('div', 'hand-lines')
    const foot = element('div', 'hand-foot')
    this.cost = element('span', 'hand-pay')
    this.doIt = element('button', 'btn-text hand-do', 'Do it')
    this.doIt.type = 'button'
    this.doIt.addEventListener('click', () => {
      act('confirm')
    })
    attachElementTip(tips, this.doIt)
    this.cancel = element('button', 'btn-text hand-cancel', 'Cancel')
    this.cancel.type = 'button'
    this.cancel.addEventListener('click', () => {
      act('cancel')
    })
    this.state = element('span', 'hand-state')
    foot.append(this.cost, this.doIt, this.cancel, this.state)
    this.preview.append(this.pics, this.lines, foot)
    this.root.append(row, this.preview)
  }

  show(view: HandBarView | null): void {
    this.root.hidden = view === null
    if (view === null) {
      return
    }
    const budget = String(view.budget)
    if (budget !== this.keys.budget) {
      this.keys.budget = budget
      setText(this.count, budget)
      tipOn(this.tips, this.budget, `${view.budget} ${view.budget === 1 ? 'spark' : 'sparks'}. ${BUDGET_TIP}`)
    }
    this.showButtons(view.buttons)
    this.showChips(view.chips)
    this.showPreview(view.preview)
  }

  private showButtons(buttons: readonly HandButtonView[]): void {
    const key = JSON.stringify(buttons)
    if (key === this.keys.buttons) {
      return
    }
    this.keys.buttons = key
    for (const b of buttons) {
      const held = this.buttons.get(b.key)
      if (held === undefined) {
        continue
      }
      held.node.classList.toggle('is-off', b.off)
      held.node.classList.toggle('is-open', b.open)
      held.node.setAttribute('aria-disabled', String(b.off))
      held.node.setAttribute('aria-expanded', String(b.open))
      held.cost.replaceChildren(pips(b.cost))
      tipOn(this.tips, held.node, `${POWER_NAME[b.key]}, ${b.cost} ${b.cost === 1 ? 'spark' : 'sparks'}. ${b.tip}`)
    }
  }

  private showChips(chips: readonly HandChip[]): void {
    const key = JSON.stringify(chips)
    if (key === this.keys.chips) {
      return
    }
    this.keys.chips = key
    this.chips.replaceChildren(
      ...chips.map((chip) => {
        const node = element('span', 'hand-chip')
        node.tabIndex = 0
        node.setAttribute('role', 'img')
        node.append(pic(chip.icon), element('span', 'hand-chip-text', chip.text))
        node.dataset.tip = chip.tip
        node.setAttribute('aria-label', chip.tip)
        attachElementTip(this.tips, node)
        return node
      }),
    )
  }

  private showPreview(p: HandPreviewView | null): void {
    this.preview.hidden = p === null
    if (p === null) {
      return
    }
    const picsKey = JSON.stringify(p.pics)
    if (picsKey !== this.keys.pics) {
      this.keys.pics = picsKey
      this.pics.replaceChildren(...p.pics.map((item) => this.picOf(item)))
      this.pics.hidden = p.pics.length === 0
    }
    const linesKey = JSON.stringify([p.lines, p.civ])
    if (linesKey !== this.keys.lines) {
      this.keys.lines = linesKey
      this.lines.replaceChildren(
        ...p.lines.map((line, k) => {
          const row = element('div', 'hand-line')
          if (k === 0 && p.civ !== null) {
            const emblem = element('span', 'civ-icon hand-emblem')
            emblem.style.backgroundImage = `url(${p.civ.emblem})`
            row.append(emblem)
          }
          row.append(element('span', '', line))
          return row
        }),
      )
      this.lines.hidden = p.lines.length === 0
    }
    const footKey = JSON.stringify([p.cost, p.can, p.reason, p.state, p.busy])
    if (footKey !== this.keys.foot) {
      this.keys.foot = footKey
      this.cost.replaceChildren(pips(p.cost))
      this.cost.hidden = p.cost === 0
      this.doIt.hidden = p.busy
      this.cancel.hidden = p.busy
      this.doIt.disabled = !p.can
      this.doIt.classList.toggle('is-off', !p.can)
      tipOn(this.tips, this.doIt, p.can ? `Spend ${p.cost} ${p.cost === 1 ? 'spark' : 'sparks'}` : p.reason)
      setText(this.state, p.state)
      this.state.hidden = p.state === ''
    }
  }

  private picOf(item: HandPic): HTMLElement {
    if (item.kind === 'arrow') {
      const node = pic('arrow')
      node.classList.add('hand-arrow')
      node.setAttribute('aria-hidden', 'true')
      return node
    }
    let node: HTMLElement
    if (item.kind === 'globe') {
      const canvas = element('canvas', 'hand-globe')
      drawGlobe(canvas, item.cls)
      node = canvas
    } else if (item.kind === 'temp') {
      const canvas = element('canvas', 'card-temp hand-temp')
      drawTempShift(canvas, item.from, item.to)
      node = canvas
    } else if (item.kind === 'text') {
      node = element('span', 'hand-chip')
      node.append(pic(item.icon), element('span', 'hand-chip-text', item.text))
    } else {
      node = pic(item.icon, item.dim === true)
    }
    node.tabIndex = 0
    node.setAttribute('role', 'img')
    node.dataset.tip = item.tip
    node.setAttribute('aria-label', item.tip)
    attachElementTip(this.tips, node)
    return node
  }
}
