import { BINARY, COSMOS_BY_DEFAULT, GAME_SIM, GRAVITY, HALOS, PLANET_SYSTEMS, SMBH, STAR_GROWTH, STELLAR } from '../config'
import { accretionFeature, STAR_GROWTH_ID } from '../features/accretion'
import { binariesFeature } from '../features/binaries'
import { cosmicBangFeature } from '../features/bang/cosmic'
import { collisionsFeature } from '../features/collisions'
import { cosmosBangFeature, createCosmosFeature } from '../features/cosmos'
import type { Fate } from '../features/fate'
import { coolingFeature } from '../features/cooling'
import { dustCapFeature } from '../features/dustCap'
import type { Feature } from '../engine/feature'
import { expansionFeature } from '../features/expansion'
import { haloFeature } from '../features/halos'
import { pressureFeature } from '../features/pressure'
import { inflowFeature } from '../features/inflow'
import { discStarFormationFeature, starFormationFeature } from '../features/starFormation'
import { QUASAR_ID } from '../features/blackHoleJets'
import { GALAXY_A_ID } from '../features/galaxyA'
import type { GalaxyModel, MetalsMode, PlanetsMode } from '../save/format'
import { ENVELOPE_ESCAPES_ID, stellarEvolutionFeature } from '../features/stellarEvolution'
import { smbhFeature } from '../features/smbh'
import { remnantLimitsFeature } from '../features/remnantLimits'
import { METALS_PLANETS_ID, PLANETS_FORMING_ID, planetSystemsFeature } from '../features/planetSystems'
import { metalsFeature } from '../features/metals'
import { stellarSpinFeature } from '../features/stellarSpin'
import { Region } from '../engine/region'
import { AutoGravity, TREE_THRESHOLD } from '../sim/autoGravity'

export interface GameRegionOptions {
  disable?: string[]
  threads?: number
  spin?: number
  parallelMinMassive?: number
  binaries?: boolean
  halos?: boolean
  smbh?: boolean
  keepBirthMass?: boolean
  envelopeEscapes?: boolean
  quasar?: boolean
  cosmos?: boolean
  fate?: Fate
  galaxy?: GalaxyModel
  planets?: PlanetsMode
  metals?: MetalsMode
}

function haloFeatureSlot(): Feature[] {
  return [haloFeature()]
}

function capFeatureSlot(): Feature[] {
  return [smbhFeature]
}

/* The expanding periodic box: always the tree, no block steps, analytic halos and the central cap with quasar feedback on; no wall, no dark-energy push and no inflow, since a closed box has nowhere to inflow from. The fate picks its a(t). */
function cosmosFeatures(fate: Fate): Feature[] {
  return [cosmosBangFeature, createCosmosFeature(fate), ...haloFeatureSlot(), pressureFeature, collisionsFeature, dustCapFeature, accretionFeature, coolingFeature, starFormationFeature, discStarFormationFeature, ...(STELLAR.enabled ? [remnantLimitsFeature] : [])]
}

export function createGameRegion(seed: number, options: GameRegionOptions = {}): Region {
  const off = new Set(options.disable ?? [])
  const cosmos = options.cosmos ?? COSMOS_BY_DEFAULT
  const region = new Region(seed, GAME_SIM, {
    solver: new AutoGravity(cosmos ? 0 : TREE_THRESHOLD, GAME_SIM.theta, {
      threads: options.threads,
      spin: options.spin,
      parallelMinMassive: options.parallelMinMassive,
    }),
    blocks: GRAVITY.blockSteps && !cosmos ? { eta: GRAVITY.eta, maxRung: GRAVITY.maxRung, speedEta: GRAVITY.speedEta } : null,
  })
  const halos = cosmos || (options.halos ?? HALOS.enabled)
  const capOn = cosmos || (options.smbh ?? options.halos ?? SMBH.enabled)
  const features: Feature[] = cosmos
    ? cosmosFeatures(options.fate ?? 'lambda')
    : [
        cosmicBangFeature,
        ...(halos ? haloFeatureSlot() : []),
        expansionFeature(),
        pressureFeature,
        collisionsFeature,
        dustCapFeature,
        accretionFeature,
        coolingFeature,
        starFormationFeature,
        inflowFeature,
      ]
  if (STELLAR.enabled) {
    features.push(stellarEvolutionFeature)
  }
  if (PLANET_SYSTEMS.enabled) {
    features.push(planetSystemsFeature)
  }
  if (options.binaries ?? BINARY.enabled) {
    features.push(binariesFeature)
  }
  if (capOn) {
    features.push(...capFeatureSlot())
  }
  if ((options.metals ?? 'trace') !== 'off') {
    features.push(metalsFeature)
  }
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
  if (options.quasar === true || cosmos) {
    region.state(QUASAR_ID, () => true)
  }
  if (cosmos && options.galaxy !== 'classic') {
    region.state(GALAXY_A_ID, () => true)
  }
  if (options.planets === 'forming') {
    region.state(PLANETS_FORMING_ID, () => true)
  }
  if (options.metals === 'planets' && cosmos) {
    region.state(METALS_PLANETS_ID, () => true)
  }
  return region
}
