import type { SaveIndexEntry } from '../../save/format'
import { element, iconButton, setText } from '../dom'
import { formatCount } from '../formatCount'
import { iconSvg, type IconName } from '../icons'
import { formatYears, yearsOf } from '../timeScale'
import { attachElementTip, type TipLayer } from '../tooltip'
import { hear, menuCard } from './menuCard'
import { KEPT_CARD, KEPT_TOOLS, SHUT_LINES, SIGN_TIPS } from './menu.constants'
import type { KeptKind, KeptMore, KeptTool, MenuHands } from './menu.types'
import { toolSpot } from './menuSpots'

export const ageOf = (entry: Pick<SaveIndexEntry, 'summary'>): string => formatYears(yearsOf(entry.summary.epochTime)).toLowerCase()

/* A kept universe: its true age and counts at once, its peoples and its clock when the save has been read. Two small keys show while it is pointed at. */
export class KeptCard {
  readonly node = element('div', 'menu-kept-slot')
  readonly card: HTMLButtonElement
  readonly tools: Record<KeptTool, HTMLButtonElement>
  private readonly signs = element('span', 'menu-signs')
  private readonly more = element('span', 'menu-signs')
  private readonly fault = element('span', 'menu-card-line')
  private readonly keys = element('div', 'menu-kept-keys')

  constructor(place: number, entry: SaveIndexEntry, hands: MenuHands, private readonly tips: TipLayer) {
    this.card = menuCard(place, 'menu-kept-card', KEPT_CARD.title, hands)
    const { summary } = entry
    this.signs.append(this.sign('hourglass', ageOf(entry), SIGN_TIPS.age))
    if (summary.galaxies > 0) {
      this.signs.append(this.sign('galaxy', formatCount(summary.galaxies), SIGN_TIPS.galaxies))
    } else if (summary.stars > 0) {
      this.signs.append(this.sign('starCount', formatCount(summary.stars), SIGN_TIPS.stars))
    }
    this.signs.append(this.more)
    this.fault.hidden = true
    this.card.append(this.signs, this.fault)
    const key = (tool: KeptTool, icon: IconName): HTMLButtonElement => {
      const button = iconButton(icon, KEPT_TOOLS[tool])
      button.dataset.tip = KEPT_TOOLS[tool]
      hear(button, toolSpot(tool, place), hands)
      attachElementTip(tips, button)
      return button
    }
    this.tools = { out: key('out', 'export'), again: key('again', 'reset') }
    this.keys.append(this.tools.out, this.tools.again)
    this.node.append(this.card, this.keys)
  }

  tell({ peoples, pace }: KeptMore): void {
    this.more.replaceChildren(
      ...(peoples > 0 ? [this.sign('spark', formatCount(peoples), SIGN_TIPS.peoples)] : []),
      ...(pace === null ? [] : [this.sign(pace, '', SIGN_TIPS[pace])]),
    )
  }

  /* `on`: it or one of its small keys is pointed at. */
  show(kind: KeptKind | null, on: boolean): void {
    const shut = kind !== null && kind !== 'ready'
    this.card.classList.toggle('is-on', on)
    this.card.classList.toggle('is-shut', shut)
    this.card.classList.toggle('is-read', kind === 'ready' || kind === 'refused')
    this.card.setAttribute('aria-disabled', String(shut))
    this.keys.hidden = !on || (kind !== 'ready' && kind !== 'refused')
    this.fault.hidden = !shut
    if (shut) {
      setText(this.fault, SHUT_LINES[kind])
    }
  }

  /* A picture and its count; what it counts is a tip to the eye and a word to a screen reader. */
  private sign(icon: IconName, value: string, tip: string): HTMLElement {
    const sign = element('span', 'menu-sign')
    sign.dataset.tip = tip
    const picture = element('span', 'menu-sign-art')
    picture.innerHTML = iconSvg(icon)
    sign.append(picture, element('span', 'menu-unseen', `${tip} `), element('span', undefined, value))
    attachElementTip(this.tips, sign, false)
    return sign
  }
}
