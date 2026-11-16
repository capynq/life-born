import { HALO } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { ForceField } from '../engine/systems'

export interface HaloParams {
  velocity: number
  coreRadius: number
}

export function haloFeature(params: HaloParams = HALO): Feature {
  const read = (region: Region): HaloParams =>
    region.state<HaloParams>('halo', () => ({ velocity: params.velocity, coreRadius: params.coreRadius }))

  const force: ForceField = {
    id: 'halo',
    apply(region: Region): void {
      const { velocity, coreRadius } = read(region)
      const { bodies } = region
      const n = bodies.count
      const x = bodies.x
      const y = bodies.y
      const ax = bodies.ax
      const ay = bodies.ay
      const v2 = velocity * velocity
      const rc2 = coreRadius * coreRadius
      for (let i = 0; i < n; i++) {
        const f = -v2 / (x[i] * x[i] + y[i] * y[i] + rc2)
        ax[i] += f * x[i]
        ay[i] += f * y[i]
      }
    },
    potential(region: Region): number {
      const { velocity, coreRadius } = read(region)
      const { bodies } = region
      const rc2 = coreRadius * coreRadius
      const halfV2 = 0.5 * velocity * velocity
      let u = 0
      for (let i = 0; i < bodies.count; i++) {
        u += bodies.mass[i] * halfV2 * Math.log(bodies.x[i] * bodies.x[i] + bodies.y[i] * bodies.y[i] + rc2)
      }
      return u
    },
  }

  return defineFeature({
    id: 'halo',
    forces: [force],
    init(region: Region): void {
      read(region)
    },
  })
}
