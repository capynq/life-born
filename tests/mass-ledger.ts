import { afterEach, beforeEach } from 'bun:test'
import { GALAXY_A } from '../src/config'
import type { Region } from '../src/engine/region'
import { remnantLedger } from '../src/features/remnantLimits'

export function accountedMass(region: Region): number {
  const ledger = remnantLedger(region)
  return region.bodies.totalMass() + ledger.escaped + ledger.ventedToHalo + ledger.ventedToPool
}

export function withoutWind(run: () => void): void {
  const saved = GALAXY_A.wind
  Object.assign(GALAXY_A, { wind: 0 })
  try {
    run()
  } finally {
    Object.assign(GALAXY_A, { wind: saved })
  }
}

export function noWindHooks(): void {
  let saved = GALAXY_A.wind
  beforeEach(() => {
    saved = GALAXY_A.wind
    Object.assign(GALAXY_A, { wind: 0 })
  })
  afterEach(() => {
    Object.assign(GALAXY_A, { wind: saved })
  })
}
