import { smoothstep } from './bangFx'
import { lattice } from './opening'

export const GLOW_FLOOR = 0.6
export const GLOW_GRAIN = 0.06

export interface GlowOrigin {
  x: number
  y: number
}

export function glowFalloff(x: number, y: number, w: number, h: number, origin: GlowOrigin): number {
  const reach = Math.hypot(w, h) / 2
  const r = Math.hypot(x + 0.5 - origin.x, y + 0.5 - origin.y) / reach
  return GLOW_FLOOR + (1 - GLOW_FLOOR) * (1 - smoothstep(0, 1, r))
}

export function glowGrain(x: number, y: number): number {
  return 1 + GLOW_GRAIN * lattice(x, y)
}
