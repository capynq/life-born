import { EMBLEM_LARGE, EMBLEM_SMALL } from './civIcons'
import { pixelDataUrl } from './pixelCanvas'
import { formOf, shieldPixels, type ShieldLook } from './shieldPixels'

const urls = new Map<string, string>()

/* A people's shield as a data URL, 14 x 16 for the list, a card's head and the watch strip or 7 x 8 for map tags, tabs and chips. Each look is drawn once and kept, so a people whose story changes costs one new picture and no other is drawn again. */
export function shieldUrl(look: ShieldLook, large: boolean): string {
  const key = `${large ? 'L' : 's'}|${formOf(look)}|${look.charge}|${look.gone ? 'gone' : look.hue}|${look.pattern}|${look.stars ? 1 : 0}`
  let url = urls.get(key)
  if (url === undefined) {
    const [w, h] = large ? EMBLEM_LARGE : EMBLEM_SMALL
    const pixels = shieldPixels(look, large)
    url = pixelDataUrl(w, h, (x, y) => pixels[y * w + x])
    urls.set(key, url)
  }
  return url
}
