import { turnTo } from '../../base/math'
import { POINTED, READING, REACH } from '../map.constants'
import type { Light } from './reach'

/* Where the lights stand on the picture. */
export interface Onto {
  x(light: Light): number
  y(light: Light): number
}

/* What the pointer is on: an open star before one that is only seen, then the nearest. */
export function underPointer(lights: readonly Light[], on: Onto, mx: number, my: number): Light | null {
  let best: Light | null = null
  let least: number = POINTED.cells
  for (const light of lights) {
    const d = Math.hypot(on.x(light) - mx, on.y(light) - my) + (light.open ? 0 : POINTED.cells / 2)
    if (d < least) {
      least = d
      best = light
    }
  }
  return best
}

/* The same, but for her own star, the first of all: there is none to go to. */
export function otherAt(all: readonly Light[], on: Onto, mx: number, my: number): Light | null {
  const light = underPointer(all, on, mx, my)
  return light === all[0] ? null : light
}

/* Her light reaches it: any she can leap to, and some way beyond. */
export const readable = (light: Light | null): boolean => light !== null && (light.open || light.units < REACH.units * READING.far)

/* What her nose shows, turned by keys: the open star closest to its line, a near one before a far one; while none is open, any whose light can be read. */
export function beforeNose(lights: readonly Light[], nose: number): Light | null {
  let best: Light | null = null
  let least = Infinity
  const none = !lights.some((k) => k.open)
  for (const light of lights) {
    const off = Math.abs(turnTo(nose, Math.atan2(light.dv, light.du)))
    if ((none ? readable(light) : light.open) && off < POINTED.cone) {
      const d = off / POINTED.cone + light.units / REACH.units / 2
      if (d < least) {
        least = d
        best = light
      }
    }
  }
  return best
}
