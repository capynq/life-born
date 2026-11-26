import { lifeClimate } from './lifePaint'
import type { PlanetLook } from './look'
import type { Climate, Surface } from './types'

/* The one place a world's marks are painted onto its climate, after the life gate and before its look. The life paint (LB-117) goes first; the civilisation layers (LB-9 C6) come next in this chain, read from the same look, each one cached per base climate and its own key. */
export function paintedClimate(base: Climate, surface: Surface, look: PlanetLook): Climate {
  return lifeClimate(base, surface, look.life)
}
