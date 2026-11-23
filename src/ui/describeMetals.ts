import { BAND_EDGES, type Band, type MetalBands } from '../galaxies/metalBands'
import { isGiant } from '../systems/formation'
import { fehOf, knownZ, metalTier } from '../systems/metallicity'
import type { PlanetSpec } from '../systems/types'
import { MINUS } from './describeFormat'

const TRACE_Z = 0.001
export const METALS_HEADING = 'METALS × SUN'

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
  const tail = atBirth ? ' · AT BIRTH' : ''
  return z < TRACE_Z ? `METALS NEARLY NONE${tail}` : `METALS ${formatZ(z)}× SUN${tail}`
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

/* The card line for a system whose birth metals left slots unbuilt: what never formed, and why. The metals line above it already gives the star's birth metals. */
export function barrenLine(z: number, planets: readonly Pick<PlanetSpec, 'index' | 'composition'>[], barren: number): string | undefined {
  if (barren === 0 || planets.length === 0) {
    return undefined
  }
  const never = planets.filter((p) => p.index < 8 && ((barren >>> p.index) & 1) !== 0)
  if (never.length === 0) {
    return undefined
  }
  const rocky = planets.filter((p) => !isGiant(p))
  const rockyNever = never.filter((p) => !isGiant(p))
  let what: string
  if (never.length === planets.length) {
    what = 'no planets formed'
  } else if (rocky.length > 0 && rockyNever.length === rocky.length) {
    what = 'no rocky worlds'
  } else if (rockyNever.length === 0) {
    what = `${plural(never.length, 'giant', 'giants')} never formed`
  } else {
    what = `${plural(never.length, 'world', 'worlds')} never formed`
  }
  return `${what.charAt(0).toUpperCase()}${what.slice(1)} · ${z > 0 ? 'too few metals at birth' : 'no metals at birth'}`
}
