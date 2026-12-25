import { artBox } from './artUnit'
import type { AskItemView } from './ask.types'
import { signTip } from './askText'
import { cardSprite } from './cardSprite'
import { EMBLEM_SMALL, iconUrl } from './civIcons'
import type { CivTabView } from './civTab'
import { element } from './dom'

/* A question while the UI is hidden: the shield of the people that asks and the picture of its turning point, small, in a corner of the bare view, so the clock never slows without a reason in sight. A click brings the UI back, with the question on its card. The game's own tips are hidden with the UI, so its words are the browser's title. */
export class AskSign {
  readonly root: HTMLButtonElement
  private readonly emblem = element('span', 'civ-emblem')
  private readonly icon = cardSprite()
  private sig = ''

  constructor(parent: HTMLElement, open: () => void) {
    this.root = element('button', 'btn ask-sign')
    this.root.type = 'button'
    this.root.hidden = true
    artBox(this.emblem, EMBLEM_SMALL[0], EMBLEM_SMALL[1])
    this.root.append(this.emblem, this.icon)
    this.root.addEventListener('click', open)
    parent.append(this.root)
  }

  render(item: AskItemView | null, people: CivTabView | null, emblem: string): void {
    const sig = item === null || people === null ? '' : `${item.key}|${emblem}|${people.name}|${people.hue}`
    if (sig === this.sig) {
      return
    }
    this.sig = sig
    this.root.hidden = sig === ''
    if (item !== null && people !== null) {
      this.root.style.setProperty('--civ-hue', people.hue)
      this.emblem.style.backgroundImage = emblem === '' ? '' : `url(${emblem})`
      this.icon.style.backgroundImage = `url(${iconUrl(item.icon)})`
      const tip = signTip(people.name, item.title)
      this.root.setAttribute('aria-label', tip)
      this.root.title = tip
    }
  }
}
