import { BAND_EDGES, type Band, type MetalBands } from '../galaxies/metalBands'
import { isGiant } from '../systems/formation'
import { HOT_CLEAR_X } from '../systems/variety'
import { fehOf, knownZ, metalTier } from '../systems/metallicity'
import type { PlanetSpec } from '../systems/types'
import { MINUS } from './describeFormat'
import { capitalise } from './sentence'

const TRACE_Z = 0.001
export const METALS_HEADING = 'Metals × Sun'

/* The four radial bins of the galaxy strip, in the player's words. */
export const ZONE_NAMES: readonly string[] = ['core', 'inner', 'outer', 'outskirts']
const ZONE_CENTRES = BAND_EDGES.slice(1).map((edge, k) => (edge + BAND_EDGES[k]) / 2)

export function formatZ(z: number): string {
  if (z < TRACE_Z) {
    return `<${TRACE_Z}`
  }
  if (z >= 10) {
    return z.toFixed(0)
  }
  return z >= 1 ? z.toFixed(1) : z.toPrecision(2)
}

export function formatFeh(z: number): string {
  const feh = fehOf(z)
  const text = Math.abs(feh).toFixed(2)
  return feh < -0.005 ? `${MINUS}${text}` : `+${text}`
}

/* The star card line, in plain words: the star's metals as a multiple of the Sun's, or nothing when they are not known. */
export function metalsLine(z: number, atBirth = false): string | undefined {
  if (!knownZ(z)) {
    return undefined
  }
  const tail = atBirth ? ' · at birth' : ''
  return z < TRACE_Z ? `Metals nearly none${tail}` : `Metals ${formatZ(z)}× Sun${tail}`
}

/* The galaxy-wide median of the four zone medians, each weighted by the stars of its zone. */
export function galaxyMedianZ(bands: Pick<MetalBands, 'medians' | 'counts'>): number | null {
  const zones = bands.medians.flatMap((z, k) => (z === null ? [] : [{ z, weight: Math.max(1, bands.counts[k]) }])).sort((a, b) => a.z - b.z)
  const total = zones.reduce((sum, zone) => sum + zone.weight, 0)
  let seen = 0
  for (const zone of zones) {
    seen += zone.weight
    if (seen * 2 >= total) {
      return zone.z
    }
  }
  return null
}

/* The galaxy card's strip heading, with the galaxy's median as its number like the star card's line, or the bare heading while no zone has a value. */
export function galaxyMetalsHeading(bands: Pick<MetalBands, 'medians' | 'counts'>): string {
  const z = galaxyMedianZ(bands)
  return z === null ? METALS_HEADING : (metalsLine(z) ?? METALS_HEADING)
}

/* The hover note under the metals line, where the exact terms live: the tier and [Fe/H]. */
export function metalsTip(z: number): string | undefined {
  if (!knownZ(z)) {
    return undefined
  }
  if (z < TRACE_Z) {
    return `Born with less than ${TRACE_Z} of the Sun's metals · pristine`
  }
  return `Metals as a multiple of the Sun's · ${metalTier(z)} · [Fe/H] ${formatFeh(z)}`
}

/* The zones whose centre the band covers, or the zone holding the band's middle when it falls between two centres. */
function zonesOf(band: Band): number[] {
  const zones = ZONE_CENTRES.flatMap((centre, k) => (centre >= band.inner && centre <= band.outer ? [k] : []))
  if (zones.length > 0) {
    return zones
  }
  const middle = (band.inner + band.outer) / 2
  let zone = 0
  while (zone + 1 < ZONE_NAMES.length && BAND_EDGES[zone + 1] <= middle) {
    zone++
  }
  return [zone]
}

/* The galaxy card line under the metals strip: in which zones rocky worlds are likely. */
export function bandLine(bands: MetalBands): string | undefined {
  const { band } = bands
  if (band === null) {
    return bands.poor ? 'Too metal-poor for rocky worlds yet' : undefined
  }
  const zones = zonesOf(band)
  const first = ZONE_NAMES[zones[0]]
  const last = ZONE_NAMES[zones[zones.length - 1]]
  if (zones.length === ZONE_NAMES.length) {
    return 'Rocky worlds likely: everywhere'
  }
  if (zones.length === 1) {
    return `Rocky worlds likely: ${first} only`
  }
  return `Rocky worlds likely: ${first} ${zones.length === 2 ? 'and' : 'to'} ${last}`
}

/* What the galaxy card shows of its metals: the strip and the band line, since the planet rule decides which worlds form. */
export function galaxyMetalLines(bands: MetalBands): { metals: MetalBands; band?: string } {
  return { metals: bands, band: bandLine(bands) }
}

function plural(n: number, one: string, many: string): string {
  return n === 1 ? `1 ${one}` : `${n} ${many}`
}

/* The card line for a system whose birth metals left slots unbuilt: what never formed, and why. The metals line above it already gives the star's birth metals. A hot Jupiter that formed has swept the slots inside HOT_CLEAR_X, and `metalShort` says whether a slot's metals alone kept it from forming: one they did not was too big for its host. */
export function barrenLine<P extends Pick<PlanetSpec, 'index' | 'composition' | 'wide'> & { x?: number }>(z: number, planets: readonly P[], barren: number, metalShort: (planet: P) => boolean): string | undefined {
  if (barren === 0 || planets.length === 0) {
    return undefined
  }
  /* A wide giant is a rare extra, never one of the worlds a star is missing. */
  const chain = planets.filter((p) => p.wide !== true)
  const never = chain.filter((p) => p.index < 8 && ((barren >>> p.index) & 1) !== 0)
  if (never.length === 0) {
    return undefined
  }
  const sweeper = chain.find((p) => p.composition === 'hotJupiter' && !never.includes(p))
  const swept = sweeper === undefined ? [] : never.filter((p) => p.index !== sweeper.index && (p.x ?? Infinity) < HOT_CLEAR_X)
  const left = never.filter((p) => !swept.includes(p))
  const pool = chain.filter((p) => !swept.includes(p))
  const parts: string[] = []
  if (swept.length > 0) {
    parts.push(`${plural(swept.length, 'world', 'worlds')} cleared by a hot Jupiter`)
  }
  if (left.length > 0) {
    const metals = left.some(metalShort)
    const host = !left.every(metalShort)
    const cause = z <= 0 ? 'no metals at birth' : metals && host ? 'too few metals and too light a host' : host ? 'too light a host' : 'too few metals at birth'
    parts.push(`${neverPhrase(left, pool)} · ${cause}`)
  }
  const line = parts.join(' · ')
  return capitalise(line)
}

function neverPhrase(never: readonly Pick<PlanetSpec, 'index' | 'composition'>[], pool: readonly Pick<PlanetSpec, 'index' | 'composition'>[]): string {
  const solid = pool.filter((p) => p.composition === 'rocky' || p.composition === 'icy')
  const solidNever = never.filter((p) => p.composition === 'rocky' || p.composition === 'icy')
  if (never.length === pool.length) {
    return 'no planets formed'
  }
  if (solid.length > 0 && solidNever.length === solid.length) {
    return 'no rocky worlds'
  }
  if (never.every((p) => isGiant(p))) {
    return `${plural(never.length, 'giant', 'giants')} never formed`
  }
  return `${plural(never.length, 'world', 'worlds')} never formed`
}
