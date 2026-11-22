import { BAND_EDGES, type MetalBands } from '../galaxies/metalBands'
import { isGiant } from '../systems/formation'
import { fehOf, knownZ, metalTier } from '../systems/metallicity'
import type { PlanetSpec } from '../systems/types'

const TRACE_Z = 0.001
const MINUS = '−'

export function formatZ(z: number): string {
  if (z >= 10) {
    return z.toFixed(0)
  }
  return z >= 1 ? z.toFixed(1) : z.toPrecision(2)
}

export function formatFeh(z: number, digits = 2): string {
  const feh = fehOf(z)
  const text = Math.abs(feh).toFixed(digits)
  return feh < -0.5 * Math.pow(10, -digits) ? `${MINUS}${text}` : `+${text}`
}

/* The star card line: Z/Z☉, [Fe/H] and the tier, or nothing when the star's metals are not known. */
export function metalsLine(z: number): string | undefined {
  if (!knownZ(z)) {
    return undefined
  }
  if (z < TRACE_Z) {
    return `Metals below ${TRACE_Z} Z☉ · pristine`
  }
  return `Metals ${formatZ(z)} Z☉ · [Fe/H] ${formatFeh(z)} · ${metalTier(z)}`
}

/* The galaxy card line under the metals strip: the radii, in r50, where rocky worlds are likely. */
export function bandLine(bands: MetalBands): string | undefined {
  const { band } = bands
  if (band === null) {
    return bands.poor ? 'Too metal-poor for rocky worlds yet' : undefined
  }
  const last = BAND_EDGES[BAND_EDGES.length - 1]
  if (band.inner <= 0) {
    return band.outer >= last ? `Rocky worlds likely everywhere out to ${last} r50` : `Rocky worlds likely out to ${band.outer.toFixed(1)} r50`
  }
  return `Rocky worlds likely from ${band.inner.toFixed(1)} to ${band.outer.toFixed(1)} r50`
}

function plural(n: number, one: string, many: string): string {
  return n === 1 ? `1 ${one}` : `${n} ${many}`
}

/* The card line for a system whose birth metals left slots unbuilt (?metals=planets): its tier and [Fe/H] at birth, to one decimal, and what never formed. The tier is the one the metals line above it names. */
export function barrenLine(z: number, planets: readonly Pick<PlanetSpec, 'index' | 'composition'>[], barren: number): string | undefined {
  if (barren === 0 || planets.length === 0) {
    return undefined
  }
  const never = planets.filter((p) => p.index < 8 && ((barren >>> p.index) & 1) !== 0)
  if (never.length === 0) {
    return undefined
  }
  const tier = metalTier(Math.max(z, 0))
  const head = z > 0 ? `${tier.charAt(0).toUpperCase()}${tier.slice(1)} at birth ([Fe/H] ${formatFeh(z, 1)})` : 'Pristine at birth (no metals)'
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
  return `${head}: ${what}`
}
