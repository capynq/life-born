import type { PlanetSpec, SystemSpec } from '../../systems'
import { drawnPlanetPx } from '../planetSize'
import { DISC_CLEAR_PX, DISC_INNER, DISC_LEAST, DISC_WIDTH_PX } from './disc.constants'
import { discOf, discStands, type BirthDisc } from './discBook'
import type { DiscShape } from './discPicture'
import { over } from './discStage'

const asked: DiscShape = { r: 0, inner: 0, outer: 0, flat: 1, lean: 0 }

/* The edges of a giant's disc where it is drawn `r` px wide at `zoom`. */
export function discEdges(shape: DiscShape, disc: BirthDisc, r: number, zoom: number): void {
  shape.r = r
  shape.outer = Math.min(disc.ratio * r, Math.max(disc.room * zoom, DISC_LEAST * r))
  shape.inner = Math.max(r + DISC_CLEAR_PX, DISC_INNER * r)
}

/* How far a giant's disc would reach from its middle at any `zoom`, in the giant's own drawn radii, 0 without one. It leaves the disc as it is drawn now alone. */
export function discRatioAt(system: SystemSpec, planet: PlanetSpec, zoom: number): number {
  const disc = discOf(planet)
  if (!discStands(disc)) {
    return 0
  }
  const r = drawnPlanetPx(system, planet, zoom)
  discEdges(asked, disc, r, zoom)
  return over(DISC_WIDTH_PX, asked.outer - asked.inner) > 0 ? asked.outer / r : 0
}
