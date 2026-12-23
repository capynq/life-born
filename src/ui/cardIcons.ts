import { CARD_ICONS } from './cardIcons.constants'
import { pixelUrl } from './civIcons'

/* The card's pixel pictures (LB-124 card, drawn in cardIcons.constants.ts): one per life rung, per cause of a fall, per element a world holds and per kind of body. */
export type CardIcon = keyof typeof CARD_ICONS

export function cardIconUrl(name: CardIcon, dim = false): string {
  return pixelUrl(`card-${name}`, CARD_ICONS[name], dim)
}

/* The surface ladder's pictures by rung; the under-ice ladder (1, 4, 5, 7) uses the same ones. */
export const RUNG_ICON: Readonly<Record<number, CardIcon>> = { 1: 'microbes', 2: 'sunMicrobes', 3: 'oxygen', 4: 'cells', 5: 'manyCells', 6: 'land', 7: 'minds' }
