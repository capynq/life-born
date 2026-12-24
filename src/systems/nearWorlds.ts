import type { PlanetSpec } from './types'

/* The other worlds of a system, those nearest `seat` first, by how many times farther out or in they are: the order in which a people's trips, lanes and mines reach them. */
export function nearestWorlds(planets: readonly PlanetSpec[], seat: PlanetSpec): PlanetSpec[] {
  const far = (p: PlanetSpec): number => Math.abs(Math.log(p.x / seat.x))
  return planets.filter((p) => p !== seat).sort((p, q) => far(p) - far(q) || p.index - q.index)
}
