import { PALETTE_HEX } from '../render/palette'
import { ICONS } from './icons.constants'
import { ICON_TONES } from './iconTones.constants'

export type IconName = keyof typeof ICONS

const held = new Map<IconName, string>()

/* The pixels of one letter ('#' unless another is asked for) in a small picture, as one SVG path of horizontal runs. */
export function glyphPath(rows: readonly string[], ink = '#'): string {
  let d = ''
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y]
    let x = 0
    while (x < row.length) {
      if (row[x] !== ink) {
        x++
        continue
      }
      const start = x
      while (x < row.length && row[x] === ink) {
        x++
      }
      const run = x - start
      d += `M${start} ${y}h${run}v1h-${run}z`
    }
  }
  return d
}

/* A button icon as an inline SVG, one path a tone, made once and kept. Its states are the button's (style.css): the picture itself has one look. */
export function iconSvg(name: IconName): string {
  const kept = held.get(name)
  if (kept !== undefined) {
    return kept
  }
  const rows: readonly string[] = ICONS[name]
  const w = rows[0].length
  const h = rows.length
  const inks = [...new Set(rows.join(''))].filter((ink) => ink !== '.')
  const paths = inks.map((ink) => `<path fill="${PALETTE_HEX[ICON_TONES[ink]]}" d="${glyphPath(rows, ink)}"/>`).join('')
  const svg = `<svg class="art" style="--art-w:${w};--art-h:${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${paths}</svg>`
  held.set(name, svg)
  return svg
}
