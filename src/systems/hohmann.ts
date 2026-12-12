import { AU_PER_X } from './constants'

/* The time of a Hohmann transfer between two circular orbits round a star of `massSun` suns, in years: half the period of the ellipse that touches both. Orbits are in the systems' x units. The one copy: the worker's trip lanes (civ/tripLanes.ts) and the system view's craft lanes (render/trafficLanes.ts) both import it. */
export function hohmannYears(xa: number, xb: number, massSun: number): number {
  const a = ((xa + xb) / 2) * AU_PER_X
  return (0.5 * Math.pow(a, 1.5)) / Math.sqrt(Math.max(0.05, massSun))
}
