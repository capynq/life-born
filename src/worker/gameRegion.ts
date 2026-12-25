import { GAME_SIM, PLANET_SYSTEMS, STELLAR } from '../config'
import { accretionFeature } from '../features/accretion'
import { actsFeature } from '../features/acts'
import { binariesFeature } from '../features/binaries'
import { collisionsFeature } from '../features/collisions'
import { cosmosBangFeature, createCosmosFeature } from '../features/cosmos'
import type { Fate } from '../features/fate'
import { coolingFeature } from '../features/cooling'
import { dustCapFeature } from '../features/dustCap'
import type { Feature } from '../engine/feature'
import { haloFeature } from '../features/halos'
import { galaxyRecordsFeature } from '../features/galaxyRecords'
import { civsFeature } from '../features/civs'
import { worldsFeature } from '../features/worlds'
import { handFeature } from '../features/hand'
import { lifeFeature } from '../features/life'
import { pressureFeature } from '../features/pressure'
import { discStarFormationFeature, starFormationFeature } from '../features/starFormation'
import { stellarEvolutionFeature } from '../features/stellarEvolution'
import { smbhFeature } from '../features/smbh'
import { remnantLimitsFeature } from '../features/remnantLimits'
import { planetSystemsFeature } from '../features/planetSystems'
import { metalsFeature } from '../features/metals'
import { stellarSpinFeature } from '../features/stellarSpin'
import { Region } from '../engine/region'
import { AutoGravity } from '../sim/autoGravity'

export interface GameRegionOptions {
  disable?: string[]
  threads?: number
  spin?: number
  parallelMinMassive?: number
  fate?: Fate
}

/* The expanding periodic box: always the tree, no block steps, analytic halos, the central cap with quasar feedback and galaxy model A; no wall, no dark-energy push and no inflow, since a closed box has nowhere to inflow from. The fate picks its a(t). */
export function createGameRegion(seed: number, options: GameRegionOptions = {}): Region {
  const off = new Set(options.disable ?? [])
  const region = new Region(seed, GAME_SIM, {
    solver: new AutoGravity(0, GAME_SIM.theta, {
      threads: options.threads,
      spin: options.spin,
      parallelMinMassive: options.parallelMinMassive,
    }),
  })
  const features: Feature[] = [
    cosmosBangFeature,
    createCosmosFeature(options.fate ?? 'lambda'),
    haloFeature(),
    galaxyRecordsFeature,
    pressureFeature,
    collisionsFeature,
    dustCapFeature,
    accretionFeature,
    coolingFeature,
    starFormationFeature,
    discStarFormationFeature,
    ...(STELLAR.enabled ? [remnantLimitsFeature] : []),
  ]
  if (STELLAR.enabled) {
    features.push(stellarEvolutionFeature)
  }
  if (PLANET_SYSTEMS.enabled) {
    features.push(planetSystemsFeature)
    if (!off.has(planetSystemsFeature.id)) {
      features.push(lifeFeature)
    }
    if (!off.has(planetSystemsFeature.id) && !off.has(lifeFeature.id) && !off.has(galaxyRecordsFeature.id)) {
      features.push(civsFeature)
      if (!off.has(civsFeature.id)) {
        features.push(worldsFeature)
      }
    }
    if (!off.has(planetSystemsFeature.id) && !off.has(lifeFeature.id)) {
      features.push(handFeature, actsFeature)
    }
  }
  features.push(binariesFeature)
  features.push(smbhFeature)
  features.push(metalsFeature)
  features.push(stellarSpinFeature)
  for (const feature of features) {
    if (!off.has(feature.id)) {
      region.install(feature)
    }
  }
  return region
}
