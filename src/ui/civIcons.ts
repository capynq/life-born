import { PALETTE_HEX } from '../render/palette'
import { SPRITE_ART } from './artUnit'
import { CIV_ICONS } from './civIcons.constants'
import { ICON_TONES } from './iconTones.constants'
import { pixelDataUrl } from './pixelCanvas'

/* The windows' pixel pictures: the civilisations' own (civIcons.constants.ts) and the one drawer every set shares. Each is drawn once to a data URL and reused. The peoples' shields are in shieldPixels.ts. */

export type CivIcon = keyof typeof CIV_ICONS

/* The two sizes of a people's shield, in art pixels. */
export const EMBLEM_SMALL: readonly [number, number] = [7, 8]
export const EMBLEM_LARGE: readonly [number, number] = [14, 16]

const urls = new Map<string, string>()

/* An icon as a data URL, one canvas pixel per icon pixel (CSS scales it with crisp edges); dim greys it for an ended civ. */
export function iconUrl(name: CivIcon, dim = false): string {
  return pixelUrl(name, CIV_ICONS[name], dim)
}

/* Any pixel picture in the icon tones (iconTones.constants.ts), drawn once per key and kept: the card's, the eras' and the traffic row's pictures share it with the civ icons. */
export function pixelUrl(name: string, rows: readonly string[], dim = false): string {
  const key = `${name}:${dim ? 1 : 0}`
  const held = urls.get(key)
  if (held !== undefined) {
    return held
  }
  const url = pixelDataUrl(rows[0]?.length ?? SPRITE_ART, rows.length, (x, y) => {
    const tone = ICON_TONES[rows[y][x]]
    const col = tone === undefined ? undefined : PALETTE_HEX[tone]
    return col !== undefined && dim ? greyOf(col) : col
  })
  urls.set(key, url)
  return url
}

function greyOf(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const g = Math.round((((n >> 16) & 255) + ((n >> 8) & 255) + (n & 255)) / 3 * 0.5)
  return `rgb(${g},${g},${g + 8})`
}
