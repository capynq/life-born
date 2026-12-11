import { edgeInk, shadeInk } from '../render/civInk'
import { RING_HABITATS, ringStepOf, type CivLook } from './civLook'
import type { OrbitSprite } from './overlay'
import { RING_PERIOD, RING_REACH, RING_TILT } from './homeRing.constants'

const TAU = 2 * Math.PI
const NO_RING: readonly OrbitSprite[] = []

/* The home ring's sprites on the globe (W5, design 11.3): the ring line as one arc and floor(ring x 12) habitats on it, from the ring's step in the paint key, so one key is one picture. None for a world with no ring, a colony or ruins. */
export function homeRingSprites(civ: CivLook): readonly OrbitSprite[] {
  const step = ringStepOf(civ.ring)
  if (step === 0 || civ.colony) {
    return NO_RING
  }
  const habitats = step - 1
  const span = TAU * Math.max(0.5, habitats) / RING_HABITATS
  const out: OrbitSprite[] = [{ a: RING_REACH, tilt: RING_TILT, phase: span, period: RING_PERIOD, glyph: 'arc', arc: span, color: shadeInk(civ.hue) }]
  for (let k = 0; k < habitats; k++) {
    out.push({ a: RING_REACH, tilt: RING_TILT, phase: (span * (k + 0.5)) / habitats, period: RING_PERIOD, glyph: 'cross', color: edgeInk(civ.hue) })
  }
  return out
}
