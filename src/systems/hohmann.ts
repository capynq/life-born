import { AU_PER_X } from './constants'

/* The time of a Hohmann transfer between two circular orbits round a star of `massSun` suns, in years: half the period of the ellipse that touches both. Orbits are in the systems' x units. The same formula as `hohmannYears` in render/trafficLanes.ts (which still holds its own copy until the page imports this one). */
export function hohmannYears(xa: number, xb: number, massSun: number): number {
  const a = ((xa + xb) / 2) * AU_PER_X
  return (0.5 * Math.pow(a, 1.5)) / Math.sqrt(Math.max(0.05, massSun))
}
