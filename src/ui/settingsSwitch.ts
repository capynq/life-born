import { artBox } from './artUnit'
import { pixelUrl } from './civIcons'
import { element } from './dom'
import { WIDE_ICONS } from './icons.constants'

/* A drawn on/off switch (LB-135): a knob in a slot, lit when it is on. Its row names it. */
export function settingsSwitch(name: string, on: boolean, set: (on: boolean) => void): HTMLButtonElement {
  const button = element('button', 'settings-switch')
  button.type = 'button'
  button.dataset.setting = name
  button.setAttribute('role', 'switch')
  button.setAttribute('aria-checked', String(on))
  const drawn = on ? 'switchOn' : 'switchOff'
  const rows = WIDE_ICONS[drawn]
  const picture = element('span', 'settings-switch-pic')
  artBox(picture, rows[0].length, rows.length)
  picture.style.backgroundImage = `url(${pixelUrl(drawn, rows)})`
  button.append(picture)
  button.addEventListener('click', () => set(!on))
  return button
}
