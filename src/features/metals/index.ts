import { defineFeature, type Feature } from '../../engine/feature'
import type { Region } from '../../engine/region'
import { metalMixSystem } from './mixing'
import { promptEnrich } from './prompt'
import { METALS_ID, metalLedger } from './state'

export { birthZ, markMetalsSince, METALS, METALS_ID, madeTotal, metalLedger, metalsOn, relZ, type MetalChannel, type MetalLedger } from './state'
export { ccYield, nearestHalo, noteLost, physMass, plainTrace, setMetal, takeMetal, traceEjecta, traceOf, ventMetal, zOf, type Trace } from './flows'
export { deathTrace, pairDeathMetals } from './deaths'
export { bodyTotal, carry, feedCool, feedGive, feedRetire, feedSpawn, grainsFrom, holeZ, hotDrop, hotHold, hotMove, hotRain, hotTake, ledgerTotal } from './ledgers'

/* The metals tracer (LB-63). It creates the ledger, enriches the gas at each birth and mixes the gas. Nothing in the sim reads metal, so the body state is the same with it on or off. With it absent, every hook returns at once. */
export const metalsFeature: Feature = defineFeature({
  id: METALS_ID,
  systems: [metalMixSystem],
  init(region: Region): void {
    metalLedger(region)
    region.events.on('starBorn', (event) => {
      promptEnrich(region, event.x, event.y, event.mass)
    })
  },
})
