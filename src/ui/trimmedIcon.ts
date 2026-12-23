import { pixelUrl, type CivIcon } from './civIcons'
import { CIV_ICONS } from './civIcons.constants'

export interface TrimmedIcon {
  url: string
  /* Its height, in art pixels. */
  rows: number
}

/* An icon without the empty rows above and below its picture, for a row that centres it on its words. */
export function trimmedIcon(name: CivIcon): TrimmedIcon {
  const drawn = CIV_ICONS[name].filter((row) => /[^.]/.test(row))
  return { url: pixelUrl(`${name}:trimmed`, drawn), rows: drawn.length }
}
