import { defineFeature, type Feature } from '../../engine/feature'
import type { Region } from '../../engine/region'
import { setCivScript } from '../civs/state'
import { watchLandMoves } from '../planetSystems/landMoved'
import { worldsPass } from './run'
import { worldScriptFor } from './script'
import { worldsStateOf } from './state'
import { WORLDS_ID } from './types'

export { worldDigestOf } from './digest'
export { emptyWorldTables, worldFrame, WORLD_CITY_NAMES, WORLD_CLASS_CODES, WORLD_COUNTRY_NAMES, WORLD_LOG_NAMES, WORLD_REGION_NAMES, WORLD_ROW_NAMES, WORLD_WAR_NAMES, type WorldTables } from './frame'
export { catchUpWorlds, worldsAfterRun } from './run'
export { compactEnded, trimEnded } from './ended'
export { worldsStateOf } from './state'
export { worldStats, type WorldStats } from './stats'
export { ENDED_WORLDS_KEPT, WORLD_TICKS_PER_STEP, WORLDS_ID, type LandKey, type WorldRecord, type WorldsState, type WorldWatch } from './types'
export { requestLookBack, setEndedKept, setWorldsBudget, setWorldsForced, setWorldWatch, tapWorldRows, worldWatchOf } from './watch'

/* The world model in the sim (world-sim design, W3): one world per home world of a civ founded by minds, its countries, cities and wars realised from the civ's key script (rows written by a reader the civ world carries, civs/state.ts setCivScript) and ticked by a pass right after the civ pass, a few ticks a step, the land built in slices. One way: nothing flows back into the civs. State is one feature-state key, `worlds`; no body column, no component, no command. */
export const worldsFeature: Feature = defineFeature({
  id: WORLDS_ID,
  dependsOn: ['civs'],
  systems: [worldsPass],
  init(region: Region): void {
    worldsStateOf(region)
    watchLandMoves(region)
    setCivScript(region, worldScriptFor(region))
  },
})
