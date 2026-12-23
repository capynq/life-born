import { artBox, SPRITE_ART } from './artUnit'
import { element } from './dom'

/* One 10 x 10 picture on the card. */
export function cardSprite(url = '', className = 'civ-icon'): HTMLSpanElement {
  const node = element('span', className)
  artBox(node, SPRITE_ART)
  node.style.backgroundImage = url === '' ? '' : `url(${url})`
  return node
}
