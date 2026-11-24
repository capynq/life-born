import { hash32 } from '../sim/rng'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'

export const HOLE_STAR_COUNT = 800
export const HOLE_STAR_SPREAD_PX = 55
const COLOURS = [C.slate, C.slate, C.slate, C.steel, C.steel, C.mist] as const

export interface StarLens {
  plotStar(fb: Framebuffer, x: number, y: number, color: number): void
}

/* A decorative layer of dim stars seeded by the hole, dense around it where the lens shows them and thinning smoothly outward (a Rayleigh spread, so there is no edge): each is plotted through the lens, so the shadow reads as a place where stars are missing and the Einstein arcs show as their stretched images. Fixed on screen, so it does not drift with the camera. */
export function drawHoleStars(fb: Framebuffer, lens: StarLens, seed: number, cx: number, cy: number, share = 1): void {
  const count = Math.floor(HOLE_STAR_COUNT * Math.min(1, Math.max(0, share)))
  for (let k = 0; k < count; k++) {
    const angle = (hash32(seed, 0x4100 + k) / 4294967296) * 2 * Math.PI
    const radius = HOLE_STAR_SPREAD_PX * Math.sqrt(-2 * Math.log(1 - hash32(seed, 0x8100 + k) / 4294967297))
    const colour = COLOURS[hash32(seed, 0xc100 + k) % COLOURS.length]
    lens.plotStar(fb, cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, colour)
  }
}
