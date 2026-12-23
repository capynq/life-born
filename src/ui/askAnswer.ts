import { aloneText, aloneTip } from './askText'
import { cardSprite } from './cardSprite'
import { iconUrl, type CivIcon } from './civIcons'
import { element } from './dom'
import { attachElementTip, type TipLayer } from './tooltip'

export interface AskAnswerView {
  n: number
  icon: CivIcon
  label: string
  effect: string
  alone?: string
  tip?: string
}

/* Odds ("1 in 12") never break over two lines. */
const whole = (text: string): string => text.replace(/(\d+) in (\d+)/g, '$1\u00a0in\u00a0$2')

/* One answer as a wide key: its number, its picture, its label and what it does. */
export function askAnswer(tips: TipLayer, view: AskAnswerView, act: () => void): HTMLButtonElement {
  const button = element('button', 'ask-answer')
  button.type = 'button'
  const words = element('span', 'ask-words')
  words.append(element('span', 'ask-label', view.label))
  if (view.effect !== '') {
    words.append(element('span', 'ask-effect', whole(view.effect)))
  }
  if (view.alone !== undefined) {
    words.append(' ', element('span', 'ask-alone', whole(aloneText(view.alone))))
  }
  const mark = element('span', 'ask-mark')
  mark.append(element('span', 'ask-key', String(view.n)), cardSprite(iconUrl(view.icon)))
  button.append(mark, words)
  const tip = view.tip ?? (view.alone === undefined ? '' : aloneTip(view.alone))
  if (tip !== '') {
    button.dataset.tip = tip
    button.setAttribute('aria-description', tip)
    attachElementTip(tips, button)
  }
  button.addEventListener('click', act)
  return button
}
