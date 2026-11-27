import { glyphPath } from './icons'

/* The card's small one-colour glyphs (LB-127), drawn at the card's unit like every other card picture: the saved mark on a strip slot and the rename pencil by the title, small enough to sit beside the text. */
export const SAVED_PIP = ['..#..', '.###.', '#####', '.###.', '#.#.#'] as const
export const PENCIL = ['...##', '..###', '.###.', '###..', '##...'] as const

/* A glyph ('#' on) as an inline SVG sized by the card's unit. */
export function glyphSvg(rows: readonly string[]): string {
  const w = rows[0]?.length ?? 0
  const h = rows.length
  return `<svg class="art" style="--art-w:${w};--art-h:${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true" focusable="false"><path d="${glyphPath(rows)}"/></svg>`
}
