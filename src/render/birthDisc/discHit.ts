import { HIT_DENSITY } from './disc.constants'
import type { DiscShape } from './discPicture'
import type { DiscPlace } from './discPlace'
import type { DiscGap } from './discTable'

/* Whether the point (dx, dy) from its middle lies on a disc, and not in a gap a moon cleared nor inside or outside of it. */
export function onDisc({ inner, outer, flat, lean }: DiscShape, gaps: readonly DiscGap[], dx: number, dy: number): boolean {
  const c = Math.cos(lean)
  const s = Math.sin(lean)
  const far = Math.hypot(dx * c + dy * s, (dy * c - dx * s) / flat)
  if (far < inner || far > outer) {
    return false
  }
  const at = (far - inner) / (outer - inner)
  return gaps.every((gap) => Math.abs(gap.at - at) >= gap.wide / 2)
}

/* The same for a giant's disc as it is drawn; one with next to no dust left is not hit. */
export function onPlace(place: DiscPlace | null | undefined, dx: number, dy: number): boolean {
  return place !== null && place !== undefined && place.alpha * place.disc.stage.density >= HIT_DENSITY && onDisc(place.shape, place.gaps, dx, dy)
}
