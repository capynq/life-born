import { PALETTE_HEX } from '../render/palette'
import { glyphPath } from './icons'
import { ICON_TONES } from './iconTones.constants'

/* The card's small glyphs (LB-127), in the icon tones (iconTones.constants.ts) and drawn at the card's unit like every other card picture: the saved mark on a strip slot, a lost world's cross and the ring of one that left its star, and the rename pencil by the title, small enough to sit beside the text. */
export const SAVED_PIP = ['..p..', 'ppyyo', '.yyo.', '.yyo.', 'y...o'] as const
export const PENCIL = ['...Pr', '..pyR', '.pyO.', 'ayO..', 'hD...'] as const

export const LOST_CROSS = ['R...R', '.R.R.', '..R..', '.R.R.', 'R...R'] as const
export const ROGUE_RING = ['.ddd.', 'd...d', 'd...d', 'd...d', '.ddd.'] as const

/* A toned picture as SVG paths, one a tone. */
export function tonePaths(rows: readonly string[]): string {
  const inks = [...new Set(rows.join(''))].filter((ink) => ink !== '.')
  return inks.map((ink) => `<path fill="${PALETTE_HEX[ICON_TONES[ink]]}" d="${glyphPath(rows, ink)}"/>`).join('')
}

/* A toned picture as an inline SVG sized by the card's unit. */
export function glyphSvg(rows: readonly string[]): string {
  const w = rows[0]?.length ?? 0
  const h = rows.length
  return `<svg class="art" style="--art-w:${w};--art-h:${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${tonePaths(rows)}</svg>`
}
