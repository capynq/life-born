import { defineFeature, type Feature } from '../../engine/feature'
import type { Region } from '../../engine/region'
import { Kind } from '../../sim/bodies'
import { spacingOf } from '../../sim/fof'
import { HALO_LINKING, censusSystem, scaleOf } from './census'
import { factsSystem } from './facts'
import { haloField } from './field'
import { frictionSystem } from './friction'
import { haloStateOf, rebuildTable, sizeTarget } from './model'

export { haloFrame } from './frame'

export function haloFeature(): Feature {
  return defineFeature({
    id: 'halos',
    systems: [censusSystem, factsSystem, frictionSystem],
    forces: [haloField],
    init(region: Region): void {
      rebuildTable()
      haloStateOf(region)
      region.events.on('inflationEnd', () => {
        haloStateOf(region).frozenLength = (HALO_LINKING * spacingOf(region.bodies, Kind.DarkMatter)) / scaleOf(region)
      })
    },
  })
}

export interface HaloSpec {
  x: number
  y: number
  vx?: number
  vy?: number
  M: number
  members?: number[]
}

export function addHalo(region: Region, spec: HaloSpec): number {
  const state = haloStateOf(region)
  const uid = state.nextUid++
  const anchorId = region.addBody({ kind: Kind.Halo, x: spec.x, y: spec.y, vx: spec.vx ?? 0, vy: spec.vy ?? 0, mass: 0 })
  state.records.push({
    uid,
    anchorId,
    M: spec.M,
    r_t: sizeTarget(spec.M),
    bornAt: region.epochTime(),
    mergedFrom: [],
    grainsAbsorbed: 0,
    stellarMass: 0,
    starCount: 0,
    gasMass: 0,
    centralHoleId: -1,
    members: spec.members ?? [],
    massRef: spec.M,
  })
  return uid
}
