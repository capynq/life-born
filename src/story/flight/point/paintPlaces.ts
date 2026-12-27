import { TAU, type RGB } from '../../base/math'
import type { Screen } from '../../base/screen'
import { PLACES } from './pointer.constants'

const INK: Record<'warm' | 'gold', RGB> = { warm: [255, 190, 110], gold: [255, 220, 130] }

/* `r`: how far its glow goes, wider than the thing itself. */
export interface Place { x: number; y: number; r?: number }

/* What takes the thing he has with him glows softly where it stands in the picture, and the one under the pointer brightly. `z`: how large a cell is. */
export function paintPlaces(s: Screen, all: readonly Place[], on: Place | null, t: number, z: number): void {
  const breath = 0.5 + 0.5 * Math.sin((t / PLACES.breathS) * TAU)
  for (const k of all) {
    s.glow(Math.round(k.x), Math.round(k.y), (k.r ?? PLACES.r) * z, INK.warm, PLACES.dim + (PLACES.lit - PLACES.dim) * breath, 5)
  }
  if (on !== null) {
    s.glow(Math.round(on.x), Math.round(on.y), (on.r ?? PLACES.r) * z, INK.gold, PLACES.on, 5)
  }
}
