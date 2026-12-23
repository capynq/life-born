import { element } from './dom'
import { iconSvg, type IconName } from './icons'
import { attachElementTip, type TipLayer } from './tooltip'

export interface SettingsKeyParts {
  name: string
  icon: IconName
  /* Words beside the picture; a key without them is named by its row. */
  words?: string
  tip: string
  run: () => void
  tips: TipLayer | null
}

/* A key that does something at once (LB-135): a picture, with its words beside it where there is room. */
export function settingsKey({ name, icon, words, tip, run, tips }: SettingsKeyParts): HTMLButtonElement {
  const button = element('button', words === undefined ? 'btn settings-key' : 'btn settings-key has-words')
  button.type = 'button'
  button.dataset.setting = name
  button.dataset.tip = tip
  button.innerHTML = iconSvg(icon)
  if (words !== undefined) {
    button.append(element('span', undefined, words))
  }
  if (tips !== null) {
    attachElementTip(tips, button)
  }
  button.addEventListener('click', run)
  return button
}
