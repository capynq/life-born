import { COOLING } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { dampRelativeVelocity } from '../sim/merge'
import { pairsWithin } from '../sim/neighbors'
import { isSettledDust } from './accretion'

const coolingSystem: System = {
  id: 'cooling.damp',
  phase: 'post',
  order: 30,
  rateHz: 10,
  update(region: Region, dt: number): void {
    const { bodies } = region
    const pairs = pairsWithin(bodies, (i) => isSettledDust(bodies, i), COOLING.radius)
    for (let k = 0; k < pairs.length; k += 2) {
      const i = pairs[k]
      const j = pairs[k + 1]
      const r = Math.hypot(bodies.x[j] - bodies.x[i], bodies.y[j] - bodies.y[i])
      const w = (1 - r / COOLING.radius) ** 2
      const fraction = 1 - Math.exp(-COOLING.rate * w * dt)
      dampRelativeVelocity(bodies, i, j, fraction)
    }
  },
}

export const coolingFeature: Feature = defineFeature({
  id: 'cooling',
  systems: [coolingSystem],
})
