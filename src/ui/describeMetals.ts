import { BAND_EDGES, type MetalBands } from '../galaxies/metalBands'
import { fehOf, knownZ, metalTier } from '../systems/metallicity'

const TRACE_Z = 0.001
const MINUS = '−'

export function formatZ(z: number): string {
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
