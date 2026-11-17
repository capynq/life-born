import { scaledExpansion } from './world'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { ForceField } from '../engine/systems'

export interface ExpansionParams {
  lambda: number
  boundaryRadius: number
  boundaryStiffness: number
}

export function expansionFeature(params: ExpansionParams = scaledExpansion()): Feature {
  const darkEnergy: ForceField = {
    id: 'expansion.darkEnergy',
    apply(region: Region): void {
      const { bodies } = region
      const lambda = params.lambda
      for (let i = 0; i < bodies.count; i++) {
        bodies.ax[i] += lambda * bodies.x[i]
        bodies.ay[i] += lambda * bodies.y[i]
      }
    },
    potential(region: Region): number {
      const { bodies } = region
      let u = 0
      for (let i = 0; i < bodies.count; i++) {
        const r2 = bodies.x[i] * bodies.x[i] + bodies.y[i] * bodies.y[i]
        u -= 0.5 * params.lambda * bodies.mass[i] * r2
      }
      return u
    },
  }

  const boundary: ForceField = {
    id: 'expansion.boundary',
    apply(region: Region): void {
      const { bodies } = region
      const { boundaryRadius, boundaryStiffness } = params
      for (let i = 0; i < bodies.count; i++) {
        const x = bodies.x[i]
        const y = bodies.y[i]
        const r = Math.hypot(x, y)
        if (r <= boundaryRadius || r === 0) {
          continue
        }
        const f = (-boundaryStiffness * (r - boundaryRadius)) / r
        bodies.ax[i] += f * x
        bodies.ay[i] += f * y
      }
    },
    potential(region: Region): number {
      const { bodies } = region
      const { boundaryRadius, boundaryStiffness } = params
      let u = 0
      for (let i = 0; i < bodies.count; i++) {
        const r = Math.hypot(bodies.x[i], bodies.y[i])
        if (r > boundaryRadius) {
          const d = r - boundaryRadius
          u += 0.5 * boundaryStiffness * bodies.mass[i] * d * d
        }
      }
      return u
    },
  }

  return defineFeature({
    id: 'expansion',
    forces: [darkEnergy, boundary],
  })
}
