import { artBox, SPRITE_ART } from './artUnit'
import { element } from './dom'
import { attachElementTip, type TipLayer } from './tooltip'

/* The card's one ladder (LB-127): the life ladder on the World tab and the stage ladder on the Civilisation tab draw the same way. Every step is one sprite at the card's unit, joined by links; a step not yet reached is greyed and faint, a step reached is in colour with a lit link, and the step now carries a bar under it in the ladder's colour (--ladder-hue). The tips say the same three words. */

export type LadderState = 'off' | 'on' | 'now'

export interface LadderStepView {
  icon: string
  tip: string
  state: LadderState
  /* A drawn picture in the icon's place. */
  picture?: HTMLCanvasElement
}

const WORD: Record<LadderState, string> = { now: ' (now)', on: ' (reached)', off: ' (not yet)' }

export function ladderWord(state: LadderState): string {
  return WORD[state]
}

export class CardLadder {
  readonly root: HTMLDivElement
  private key = ''

  constructor(
    private readonly tips: TipLayer,
    className: string,
    label: string,
  ) {
    this.root = element('div', `card-ladder-row ${className}`)
    this.root.setAttribute('role', 'group')
    this.root.setAttribute('aria-label', label)
  }

  /* Rebuilt only when a step's picture, state or tip changes; `tail` (a cause mark) sits at the row's end. */
  show(steps: readonly LadderStepView[], tail: HTMLElement | null = null): void {
    const key = steps.map((s) => `${s.picture === undefined ? s.icon : 'drawn'}|${s.state}|${s.tip}`).join(',')
    if (key === this.key) {
      if (tail !== null && tail.parentElement !== this.root) {
        this.root.append(tail)
      }
      return
    }
    this.key = key
    const nodes: HTMLElement[] = []
    steps.forEach((s, k) => {
      if (k > 0) {
        nodes.push(element('span', `card-ladder-link${s.state === 'off' ? '' : ' is-on'}`))
      }
      const node = element('span', `card-ladder-step is-${s.state}`)
      if (s.picture === undefined) {
        artBox(node, SPRITE_ART)
        node.style.backgroundImage = s.icon === '' ? '' : `url(${s.icon})`
      } else {
        node.classList.add('is-picture')
        node.append(s.picture)
      }
      node.tabIndex = 0
      node.setAttribute('role', 'img')
      node.dataset.tip = s.tip
      node.setAttribute('aria-label', s.tip)
      attachElementTip(this.tips, node)
      nodes.push(node)
    })
    this.root.style.setProperty('--n', String(steps.length))
    this.root.replaceChildren(...nodes, ...(tail === null ? [] : [tail]))
  }
}
