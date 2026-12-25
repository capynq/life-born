import type { MatName } from '../mats.constants'
import { rgbOf } from './albedo'

export type Ink = Partial<Record<MatName, string>>

const kept = new Map<string, Ink>()

/* A bright map colour as cloth and paint in daylight: nearer to grey by `calm`, times `light`. */
function dyed(hex: string, calm: number, light: number, lift = 0): string {
  const rgb = rgbOf(hex)
  const grey = (rgb[0] * 3 + rgb[1] * 6 + rgb[2]) / 10
  return `#${rgb.map((v) => Math.round(Math.min(255, (v + (grey - v) * calm) * light + lift)).toString(16).padStart(2, '0')).join('')}`
}

/* A country's own colours on cloths, sails, banners and painted walls, from its colour on the globe: that colour, a darker one beside it, and a pale one to go between. The same colour gives the same ink again. */
export function inkOf(hex: string): Ink {
  const known = kept.get(hex)
  if (known !== undefined) {
    return known
  }
  const ink: Ink = { peopleA: dyed(hex, 0.16, 0.88), peopleB: dyed(hex, 0.12, 0.56), peopleC: dyed(hex, 0.35, 0.42, 140) }
  kept.set(hex, ink)
  return ink
}

export const NO_INK: Ink = {}
