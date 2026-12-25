import { element } from '../dom'
import type { MenuHands, MenuSpot } from './menu.types'

/* Pointing and focus are one. */
export function hear(button: HTMLButtonElement, spot: MenuSpot, hands: MenuHands): void {
  button.addEventListener('pointerenter', () => hands.point(spot))
  button.addEventListener('focus', () => hands.point(spot))
  button.addEventListener('click', () => hands.press(spot))
}

/* One thing in the menu that can be pointed at and pressed. Its picture is the stage's; this is the frame, the words and the button. */
export function menuCard(spot: MenuSpot, className: string, title: string, hands: MenuHands): HTMLButtonElement {
  const card = element('button', `menu-card ${className}`)
  card.type = 'button'
  card.append(element('span', 'menu-card-title', title))
  hear(card, spot, hands)
  return card
}
