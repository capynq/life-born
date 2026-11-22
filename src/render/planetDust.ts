import { hash32 } from '../sim/rng'
import { drawnOrbitRadius, type PlanetSpec } from '../systems'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { put } from './planetPrimitives'

const TAU = Math.PI * 2
const RING_INDEX = C.slate
const RING_ALPHA = 0.3
const SPECKS_PER_PX = 0.6
const SPECKS_MAX = 900
const RING_HALF_WIDTH_MIN_PX = 1.5
const RING_HALF_WIDTH_FRAC = 0.06
const RING_SALT = 0x5d17

/* A faint speckled ring at the orbit of a slot that has not formed yet: the disc the world will grow from. It is dim on purpose and never reads as a body. */
export function drawFormingRings(fb: Framebuffer, cx: number, cy: number, ppw: number, planets: readonly PlanetSpec[], forming: number, alpha: number): void {
  if (forming === 0 || alpha <= 0) {
    return
  }
  for (const p of planets) {
    if (p.index >= 32 || ((forming >>> p.index) & 1) === 0) {
      continue
    }
    const r = drawnOrbitRadius(p.x) * ppw
    if (r <= 0) {
      continue
    }
    const halfWidth = Math.max(RING_HALF_WIDTH_MIN_PX, r * RING_HALF_WIDTH_FRAC)
    const specks = Math.min(SPECKS_MAX, Math.ceil(TAU * r * SPECKS_PER_PX))
    for (let k = 0; k < specks; k++) {
      const h = hash32(k, RING_SALT + p.index)
      const angle = (TAU * k) / specks + (h & 0xff) * (TAU / 256 / specks)
      const radial = r + halfWidth * (2 * ((h >>> 8) * (1 / 16777216)) - 1)
      put(fb, cx + radial * Math.cos(angle), cy + radial * Math.sin(angle), RING_INDEX, alpha * RING_ALPHA)
    }
  }
}
