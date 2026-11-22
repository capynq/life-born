export type MetalTier = 'pristine' | 'metal-poor' | 'Sun-like' | 'metal-rich'

/* Tier edges in Z/Z☉, from the LB-63 design: pristine below 0.03, metal-poor below 0.3, Sun-like below 2, metal-rich above. */
export const PRISTINE_Z = 0.03
export const METAL_POOR_Z = 0.3
export const METAL_RICH_Z = 2

export function metalTier(z: number): MetalTier {
  if (z < PRISTINE_Z) {
    return 'pristine'
  }
  if (z < METAL_POOR_Z) {
    return 'metal-poor'
  }
  return z < METAL_RICH_Z ? 'Sun-like' : 'metal-rich'
}

export function fehOf(z: number): number {
  return Math.log10(z)
}

export function knownZ(z: number): boolean {
  return z >= 0
}
