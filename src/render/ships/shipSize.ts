import { Z0 } from '../closeup'
import { CRAFT_EASE, CRAFT_FULL_ZOOM, CRAFT_GROWTH, CRAFT_SPEED_GAIN, SHIP_LENGTH } from './ships.constants'

const SPAN = Math.log(CRAFT_FULL_ZOOM / Z0)

/* How many times its map size the common craft is drawn at a zoom: it never falls on the way in. */
export function craftScale(zoom: number): number {
  return zoom <= Z0 ? 1 : 1 + CRAFT_GROWTH * Math.pow(Math.log(zoom / Z0) / SPAN, CRAFT_EASE)
}

/* A ship's drawn length in art pixels at a zoom, by what it is for: the one size of every craft in a system. */
export function shipPx(purpose: number, zoom: number): number {
  const [base, grows] = SHIP_LENGTH[purpose]
  return base * (1 + (craftScale(zoom) - 1) * grows)
}

export function speedGain(zoom: number): number {
  return Math.pow(craftScale(zoom), CRAFT_SPEED_GAIN)
}
