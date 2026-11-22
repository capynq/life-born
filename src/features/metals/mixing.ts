import type { Region } from '../../engine/region'
import type { System } from '../../engine/systems'
import { Kind } from '../../sim/bodies'
import { pairsWithin } from '../../sim/neighbors'
import { METALS } from './state'

/* Gas grains within mixRadius share metal toward their pair mean over mixTime: Jacobi steps from the fractions at the start of the pass, each pair's weight split by the busier grain's neighbour count so no grain moves past the mean. Metal moves pairwise, so it is conserved exactly. */
function mix(region: Region, dt: number): void {
  const { bodies } = region
  const isDust = (i: number): boolean => bodies.kind[i] === Kind.Dust && bodies.mass[i] > 0
  const pairs = pairsWithin(bodies, isDust, METALS.mixRadius, region.period())
  if (pairs.length === 0) {
    return
  }
  const n = bodies.count
  const degree = new Uint16Array(n)
  for (let k = 0; k < pairs.length; k++) {
    degree[pairs[k]]++
  }
  const rate = 1 - Math.exp(-dt / METALS.mixTime)
  const { metal } = bodies
  const z = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    z[i] = isDust(i) ? metal[i] / bodies.mass[i] : 0
  }
  for (let k = 0; k < pairs.length; k += 2) {
    const i = pairs[k]
    const j = pairs[k + 1]
    const mi = bodies.mass[i]
    const mj = bodies.mass[j]
    const flux = (rate / Math.max(degree[i], degree[j])) * ((mi * mj) / (mi + mj)) * (z[j] - z[i])
    metal[i] += flux
    metal[j] -= flux
  }
}

export const metalMixSystem: System = {
  id: 'metals.mix',
  phase: 'post',
  order: 45,
  rateHz: METALS.mixHz,
  update(region: Region, dt: number): void {
    mix(region, dt)
  },
}
