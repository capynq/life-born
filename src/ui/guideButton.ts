import { element } from './dom'
import { GUIDES, guideTip, type GuideId } from './guides'
import { iconSvg } from './icons'

/* The [?] button every window carries (LB-124 guides); its mark is the bar's own [?] picture, so it adds no text to its window. It only names its guide in `data-guide`; the guide control on #ui answers clicks, tips and the / key for all of them. A picture-heavy window's [?] pulses once per session, the first time it shows. */

const pulsed = new Set<GuideId>()

function freshen(button: HTMLButtonElement, id: GuideId): void {
  const fresh = GUIDES[id].pulse === true && !pulsed.has(id)
  button.classList.toggle('is-fresh', fresh)
}

export function guideButton(id: GuideId, corner = false): HTMLButtonElement {
  const button = element('button', corner ? 'guide-btn is-corner' : 'guide-btn')
  button.type = 'button'
  button.innerHTML = iconSvg('help')
  button.setAttribute('aria-haspopup', 'dialog')
  button.addEventListener('animationend', () => {
    const shown = button.dataset.guide
    button.classList.remove('is-fresh')
    if (shown !== undefined && Object.hasOwn(GUIDES, shown)) {
      pulsed.add(shown as GuideId)
    }
  })
  setGuide(button, id)
  return button
}

/* A [?] whose content changes (the card's tabs and kinds, the codex tabs) follows it here. */
export function setGuide(button: HTMLButtonElement, id: GuideId): void {
  if (button.dataset.guide === id) {
    return
  }
  button.dataset.guide = id
  const tip = guideTip(id)
  button.dataset.tip = tip
  button.setAttribute('aria-label', tip)
  freshen(button, id)
}
