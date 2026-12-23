import { Kind } from '../../sim/bodies'
import { starTempK } from '../../systems/spin'
import type { FeedRecord } from '../../worker/feed'
import { tornRecord } from '../feedRules'
import type { FeedWorld } from '../feedTypes'
import type { StoryLook } from './look'
import type { StoryScene } from './scene.constants'

function deathScene(r: FeedRecord): StoryScene {
  if (r.extra?.end === 'blackHole') {
    return 'hole'
  }
  if (r.extra?.supernova === true) {
    return 'nova'
  }
  return r.extra?.end === 'neutronStar' ? 'pulsar' : 'dwarf'
}

function sceneOfRecord(r: FeedRecord, w: FeedWorld): StoryScene {
  switch (r.type) {
    case 'starBorn':
    case 'capGrew':
      return 'ignite'
    case 'starDied':
      return deathScene(r)
    case 'starCollision':
      return r.extra?.remnantKind === Kind.BlackHole ? 'hole' : 'collide'
    case 'blackHoleCapture':
      return tornRecord(r, w) ? 'torn' : 'hole'
    case 'compactAbsorbed':
      return r.extra?.keepKind === Kind.BlackHole ? 'hole' : 'collide'
    case 'quasarWind':
      return 'quasar'
    case 'blackHoleJet':
      return 'jet'
    case 'planetStripped':
      return r.otherId >= 0 ? 'rogue' : 'gone'
    case 'rogueAbsorbed':
      return 'gone'
    case 'nova':
      return 'flare'
    case 'typeIa':
      return 'nova'
    case 'remnantCollapsed':
      return 'hole'
    case 'pairBroken':
      return 'pair'
    case 'haloEncounter':
    case 'halosMerged':
      return 'merge'
    case 'holesMerged':
      return 'holesMerge'
  }
}

/* The scene of a sim record, and for a birth the new star's own heat. */
export function lookOfRecord(r: FeedRecord, w: FeedWorld): StoryLook {
  const scene = sceneOfRecord(r, w)
  return r.type === 'starBorn' ? { scene, tempK: Math.round(starTempK(r.value)) } : { scene }
}
