import { GAME_SIM, PLANET_SYSTEMS, STAR_GROWTH, STELLAR } from '../config'
import { accretionFeature, STAR_GROWTH_ID } from '../features/accretion'
import { binariesFeature } from '../features/binaries'
import { collisionsFeature } from '../features/collisions'
import { cosmosBangFeature, createCosmosFeature } from '../features/cosmos'
import type { Fate } from '../features/fate'
import { coolingFeature } from '../features/cooling'
import { dustCapFeature } from '../features/dustCap'
import type { Feature } from '../engine/feature'
import { haloFeature } from '../features/halos'
import { pressureFeature } from '../features/pressure'
import { discStarFormationFeature, starFormationFeature } from '../features/starFormation'
import { ENVELOPE_ESCAPES_ID, stellarEvolutionFeature } from '../features/stellarEvolution'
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
  keepBirthMass?: boolean
  envelopeEscapes?: boolean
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
  if (options.keepBirthMass ?? STAR_GROWTH.keepBirthMass) {
    region.state(STAR_GROWTH_ID, () => true)
  }
  region.state(ENVELOPE_ESCAPES_ID, () => options.envelopeEscapes ?? STELLAR.envelopeEscapes)
  return region
}
