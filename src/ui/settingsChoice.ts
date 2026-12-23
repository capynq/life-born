import { artBox } from './artUnit'
import { pixelUrl } from './civIcons'
import { element } from './dom'
import { WIDE_ICONS } from './icons.constants'
import { attachElementTip, type TipLayer } from './tooltip'

export interface SettingsOption {
  text: string
  on: boolean
  pick: () => void
  /* A picture in place of the words, which are then only read out. */
  picture?: keyof typeof WIDE_ICONS
  tip?: string
}

/* One of a few (LB-135): keys side by side, the picked one lit, as words or as pictures. */
export function settingsChoice(name: string, options: readonly SettingsOption[], tips: TipLayer | null): HTMLElement {
  const group = element('div', 'settings-seg')
  group.setAttribute('role', 'group')
  for (const option of options) {
    const button = element('button', 'btn', option.picture === undefined ? option.text : undefined)
    button.type = 'button'
    button.dataset.setting = `${name}:${option.text}`
    button.setAttribute('aria-pressed', String(option.on))
    if (option.picture !== undefined) {
      const rows = WIDE_ICONS[option.picture]
      const picture = element('span', 'settings-haze-pic')
      artBox(picture, rows[0].length, rows.length)
      picture.style.backgroundImage = `url(${pixelUrl(option.picture, rows)})`
      button.classList.add('is-picture')
      button.setAttribute('aria-label', option.text)
      button.append(picture)
    }
    if (option.tip !== undefined) {
      button.dataset.tip = option.tip
      if (tips !== null) {
        attachElementTip(tips, button)
      }
    }
    button.addEventListener('click', option.pick)
    group.append(button)
  }
  return group
}
