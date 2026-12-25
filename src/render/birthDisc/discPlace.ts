import { ringSpecFor } from '../../surface/rings'
import type { PlanetSpec, SystemSpec } from '../../systems'
import { drawnPlanetPx } from '../planetSize'
import { DISC_WIDTH_PX, DUST_SEEN, GAP_LEAST_PX, GAPS_MOST, MOON_FROM_GAP, PLACE_STEPS, TAG_END, TAG_THIN } from './disc.constants'
import { discOf, discStands, layPlanes, type BirthDisc } from './discBook'
import { discEdges } from './discEdges'
import { pickedMoon } from '../moonPlane'
import type { TagDisc } from '../systemTag'
import { discBox, type DiscShape } from './discPicture'
import { over } from './discStage'
import type { DiscGap } from './discTable'
import { eachMoonSpot, moonsShowFrom } from './moonGaps'

/* A giant's disc as it is drawn at one zoom. */
export interface DiscPlace {
  disc: BirthDisc
  shape: DiscShape
  /* As shares of its width, the biggest moon's first and the picked one's last. */
  gaps: DiscGap[]
  /* The share of its pixels let through: none where it has no room to be seen. */
  alpha: number
}

const places = new WeakMap<BirthDisc, DiscPlace & { zoom: number; step: number; ratio: number; name: string; picked: number | null }>()

/* The ring that stays behind lies level: the disc comes round to it. */
export function settle(shape: DiscShape, disc: BirthDisc, planet: PlanetSpec): void {
  const { level } = disc.stage
  const ring = level > 0 ? ringSpecFor(planet, 'gas-giant') : null
  const share = ring === null ? 0 : level
  shape.flat = disc.flat + ((ring === null ? disc.flat : Math.cos(ring.tilt)) - disc.flat) * share
  shape.lean = disc.lean * (1 - share)
}

/* Cuts a gap for each moon that shows and whose path lies in the disc, the biggest first. All of them together take no more than GAPS_MOST of it: they draw closer together for that, or, where they `yield`, the smallest go without. The moon with `picked` as its first angle has one always, and whole. */
export function clearGaps(gaps: DiscGap[], shape: DiscShape, disc: BirthDisc, planet: PlanetSpec, zoom: number, least = GAP_LEAST_PX, yields = false, picked: number | null = null): void {
  const from = moonsShowFrom(disc, planet)
  gaps.length = 0
  let total = 0
  let own: DiscGap | null = null
  eachMoonSpot(disc, planet, shape, zoom, least, ({ moon, inside, at, wide }) => {
    if (!inside) {
      return
    }
    const place = Math.round(at * PLACE_STEPS) / PLACE_STEPS
    if (planet.moons[moon].m0 === picked) {
      own = { at: place, wide }
    }
    if (zoom >= from[moon] && !(yields && total + wide > GAPS_MOST)) {
      total += wide
      gaps.push({ at: place, wide })
    }
  })
  const grown = Math.min(disc.stage.gaps, GAPS_MOST / total)
  for (const gap of gaps) {
    gap.wide = Math.round(gap.wide * grown * PLACE_STEPS) / PLACE_STEPS
  }
  if (own !== null) {
    gaps.push(own)
  }
}

/* Where a giant's birth disc lies round it at `zoom`, or null when it has none; `system` is its whole system. */
export function discPlaceOf(system: SystemSpec, planet: PlanetSpec, zoom: number): DiscPlace | null {
  const disc = discOf(planet)
  if (!discStands(disc)) {
    return null
  }
  let place = places.get(disc)
  const picked = pickedMoon()
  if (place !== undefined && place.zoom === zoom && place.picked === picked && place.step === disc.step && place.ratio === disc.ratio && place.name === planet.name) {
    return place
  }
  if (place === undefined) {
    place = { disc, shape: { r: 0, inner: 0, outer: 0, flat: disc.flat, lean: disc.lean }, gaps: [], alpha: 0, zoom, step: 0, ratio: 0, name: '', picked }
    places.set(disc, place)
  }
  Object.assign(place, { zoom, step: disc.step, ratio: disc.ratio, name: planet.name, picked })
  const { shape } = place
  discEdges(shape, disc, drawnPlanetPx(system, planet, zoom), zoom)
  place.alpha = over(DISC_WIDTH_PX, shape.outer - shape.inner)
  shape.outer = Math.max(shape.outer, shape.inner + 1)
  settle(shape, disc, planet)
  layPlanes(disc, shape.flat, shape.lean, place.alpha)
  const from = moonsShowFrom(disc, planet)
  disc.planes.forEach((plane, k) => {
    plane.shown = (disc.stage.gaps > MOON_FROM_GAP && zoom >= from[k]) || planet.moons[k].m0 === picked
  })
  clearGaps(place.gaps, shape, disc, planet, zoom, GAP_LEAST_PX, false, picked)
  return place
}

/* How much of a giant's lasting ring has come out of its birth disc. */
export function ringShareOf(place: DiscPlace | null | undefined): number {
  return place?.disc.stage.ring ?? 1
}

/* How far a world with this disc is drawn from its middle. */
export function discReachPx(place: DiscPlace | null): number {
  return place === null || place.alpha <= 0 ? 0 : place.shape.outer
}

/* The same as names and marks take it: it draws in to the giant as the last of the dust goes. */
export function discSeenPx(place: DiscPlace | null): number {
  return discReachPx(place) === 0 || place === null ? 0 : place.shape.r + (place.shape.outer - place.shape.r) * over(DUST_SEEN, place.disc.stage.density)
}

/* The box a world of reach `r` stands in with its disc, from beside which its own name is read. */
export function discRoom(place: DiscPlace | null, r: number): { r: number; side?: number } {
  const seen = discSeenPx(place)
  if (seen <= r || place === null) {
    return { r }
  }
  const { wide, high } = discBox(place.shape)
  const share = seen / place.shape.outer
  return { r: Math.max(r, high * share), side: Math.max(r, wide * share) }
}

/* What a name keeps off: discs along the disc's length, which cover it leaning as it does. */
export function discTags(out: TagDisc[], { shape }: DiscPlace, x: number, y: number): void {
  const { high } = discBox(shape)
  const deep = shape.outer * shape.flat
  for (const side of [-1, 1]) {
    for (let far = deep; far < shape.outer; far += deep) {
      const along = Math.min(far, shape.outer - deep * TAG_END) * side
      out.push({ x: x + along * Math.cos(shape.lean), y: y + along * Math.sin(shape.lean), r: Math.min(high, deep * (1 - TAG_THIN * (far / shape.outer))) })
    }
  }
}
