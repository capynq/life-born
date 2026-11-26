import type { Region } from '../../engine/region'
import { yearOfStep } from '../../engine/civClock'
import { Kind } from '../../sim/bodies'
import { createWorld } from '../../systems/civ'
import type { CivWorld } from '../../systems/civ/types'
import { queueFound } from '../../systems/civ/hooks'
import { MINDS_RUNG } from '../../systems/life'
import { isPlanetLifeSlot } from '../../systems/moons'
import { bangEpoch } from '../bang'
import { SYSTEM_COMPONENT, type SystemRecord } from '../planetSystems/types'
import { emptyGraph } from './graph'
import { presentPlanets, refreshLights, richOf } from './refresh'
import { addLight, indexOfSys, setWorld } from './state'
import type { CivState } from './types'

/* How far a step count may sit from a whole number of steps since the bang before the origin is not trusted (rev-civ measured 2.4e-5 after 2e6 steps). */
export const ORIGIN_TOLERANCE = 1e-3

/* The step the epoch began at, from the epoch clock: exact, since every step adds dt to both. */
export function originOf(region: Region): { origin: number; drift: number } {
  const elapsed = region.epochTime() / region.config.dt
  const k = Math.round(elapsed)
  return { origin: region.steps - k, drift: Math.abs(elapsed - k) }
}

/* An older save, or one with no civs (design 3.2): once the universe has begun, the loop is anchored where the bang was, the lights are read, and one civ is founded at RISING for every world that carries minds now, at the load year. LifeSlot keeps no time of minds, so an old civ starts again (old saves: no polish). It reads only the restored state, so the same save back-fills the same way. */
export function backfillCivs(region: Region, state: CivState): void {
  state.lifeWait = []
  if (bangEpoch(region) === 'singularity') {
    return
  }
  const { origin } = originOf(region)
  const k = region.steps - origin
  state.origin = origin
  const w = createWorld(region.seed, emptyGraph(), k + 1)
  w.civYear = yearOfStep(k)
  setWorld(region, state, w)
  refreshLights(region, state, w, w.civYear)
  const { bodies } = region
  const records = region.component<SystemRecord>(SYSTEM_COMPONENT)
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.Star && bodies.kind[i] !== Kind.WhiteDwarf) {
      continue
    }
    const record = records.get(bodies.id[i])
    if (record !== undefined && record.life === undefined) {
      state.lifeWait.push(record.sysId)
    }
    for (const entry of record?.life ?? []) {
      if (record === undefined || entry.mode === 0 || entry.rung < MINDS_RUNG || !isPlanetLifeSlot(entry.slot)) {
        continue
      }
      let light = indexOfSys(region, state, record.sysId)
      if (light < 0) {
        light = addLight(region, state, w, record.sysId, bodies.id[i], bodies.x[i], bodies.y[i], richOf(region, record, presentPlanets(region, record), bodies.mass[i]))
      }
      state.runs[`${record.sysId}:${entry.slot}`] = 1
      queueFound(w, { light, slot: entry.slot, run: 1, ice: entry.mode === 2 }, w.civYear)
    }
  }
  state.lifeWait.sort((a, b) => a - b)
}

/* A host in lifeWait whose entries have appeared: each world with minds and no run counted is founded at RISING at this year, as the back-fill does; hosts gone or filled leave the list. */
export function foundLateMinds(region: Region, state: CivState, w: CivWorld, seen: ReadonlyMap<number, number>, year: number): void {
  if (state.lifeWait.length === 0) {
    return
  }
  const { bodies } = region
  const records = region.component<SystemRecord>(SYSTEM_COMPONENT)
  state.lifeWait = state.lifeWait.filter((sysId) => {
    const i = seen.get(sysId)
    const record = i === undefined ? undefined : records.get(bodies.id[i])
    if (record === undefined) {
      return false
    }
    if (record.life === undefined) {
      return true
    }
    for (const entry of record.life) {
      const key = `${sysId}:${entry.slot}`
      if (entry.mode === 0 || entry.rung < MINDS_RUNG || !isPlanetLifeSlot(entry.slot) || state.runs[key] !== undefined) {
        continue
      }
      let light = indexOfSys(region, state, sysId)
      if (light < 0) {
        light = addLight(region, state, w, sysId, bodies.id[i as number], bodies.x[i as number], bodies.y[i as number], richOf(region, record, presentPlanets(region, record), bodies.mass[i as number]))
      }
      state.runs[key] = 1
      queueFound(w, { light, slot: entry.slot, run: 1, ice: entry.mode === 2 }, year)
    }
    return false
  })
}
