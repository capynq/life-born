import type { PlanetSpec } from '../../systems'
import { bodyRadiusPx, moonBasePx } from '../closeup'
import { moonPathsPx } from '../moonLayout'
import { planetRadiusPx } from '../planetGeometry'
import { drawnPlanetPx } from '../planetSize'
import { GAP_LEAST_PX, GAP_MOONS, GAP_WIDE, GAPS_MOST, OWNER_ZOOM_STEP, OWNER_ZOOMS } from './disc.constants'
import type { BirthDisc } from './discBook'
import { discEdges } from './discEdges'
import type { DiscShape } from './discPicture'
import { finenessOf } from './discTable'

/* A moon of a giant with a birth disc: where its path crosses the disc and how wide a gap it needs there, as shares of the disc's width. */
export interface MoonSpot {
  moon: number
  inside: boolean
  at: number
  wide: number
}

const paths: number[] = []
const order: number[] = []
const owners = new WeakMap<BirthDisc, { ratio: number; from: number[] }>()
const edges: DiscShape = { r: 0, inner: 0, outer: 0, flat: 1, lean: 0 }

/* Hands `each` every moon at `zoom`, the biggest first; no gap is under `least` px wide. */
export function eachMoonSpot({ system, great }: BirthDisc, planet: PlanetSpec, shape: DiscShape, zoom: number, least: number, each: (spot: MoonSpot) => void): void {
  const { moons } = planet
  const width = shape.outer - shape.inner
  const base = planetRadiusPx(planet.radiusEarth)
  const fineness = finenessOf(great)
  moonPathsPx(system, planet, zoom, paths)
  order.length = 0
  moons.forEach((_, k) => order.push(k))
  order.sort((a, b) => moons[b].radiusEarth - moons[a].radiusEarth || a - b)
  for (const moon of order) {
    const at = (paths[moon] - shape.inner) / width
    const moonPx = bodyRadiusPx(moonBasePx(base, moons[moon].radiusEarth, planet.radiusEarth), zoom)
    const wide = Math.max((GAP_WIDE[0] + (GAP_WIDE[1] - GAP_WIDE[0]) * Math.min(1, moons[moon].radiusEarth)) / fineness, least / width, (GAP_MOONS * moonPx) / width)
    each({ moon, inside: at >= -wide / 2 && at <= 1 + wide / 2, at, wide })
  }
}

/* The zoom from which on each moon shows. Which moons have room for a gap is asked at the closest zoom first and then further and further out, and one there was no room for once stays dust from there on: so a moon may come out as the view comes closer, and never goes again. */
export function moonsShowFrom(disc: BirthDisc, planet: PlanetSpec): readonly number[] {
  const held = owners.get(disc)
  if (held?.ratio === disc.ratio) {
    return held.from
  }
  const from = planet.moons.map(() => Infinity)
  const left = planet.moons.map(() => true)
  for (let zoom = OWNER_ZOOMS[1]; zoom >= OWNER_ZOOMS[0] && left.includes(true); zoom /= OWNER_ZOOM_STEP) {
    discEdges(edges, disc, drawnPlanetPx(disc.system, planet, zoom), zoom)
    edges.outer = Math.max(edges.outer, edges.inner + 1)
    let total = 0
    eachMoonSpot(disc, planet, edges, zoom, GAP_LEAST_PX, ({ moon, inside, wide }) => {
      if (!left[moon]) {
        return
      }
      if (inside && total + wide > GAPS_MOST) {
        left[moon] = false
        return
      }
      total += inside ? wide : 0
      from[moon] = zoom
    })
  }
  left.forEach((stays, moon) => {
    from[moon] = stays ? 0 : from[moon]
  })
  owners.set(disc, { ratio: disc.ratio, from })
  return from
}
