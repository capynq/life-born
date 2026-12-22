import type { Region } from '../../engine/region'
import { END, STAGE } from '../../systems/civ/config'
import type { Civ, CivScript, CivWorld } from '../../systems/civ/types'
import { habitabilityLight } from '../../systems/habitability'
import { starSystemSeed } from '../../systems/seed'
import { specFor } from '../../systems/specMemo'
import { COL, decidedOf, rowOf } from '../../systems/world/script'
import { createWorldState } from '../../systems/world/state'
import { pushRow } from '../../systems/world/tick'
import { axialTiltRad } from '../../surface'
import { globeInputsOf, type GlobeInputs } from '../../surface/inputs'
import type { PlanetSpec } from '../../systems/types'
import { civStateOf } from '../civs/state'
import { hostFacts } from '../life/facts'
import { SYSTEM_COMPONENT, type SystemRecord } from '../planetSystems/types'
import { addRecord, landKeyText, liveOf, owedMemo, recordIdOf, recordOfCiv, setOwedMemo, takeRecordId, worldsStateOf } from './state'
import { isLandRow } from './landRow'
import { countScript } from './stats'
import type { LandKey, WorldRecord, WorldsState } from './types'
import { rowTapOf } from './watch'

/* The fields that write a row (design 2.4). In the home stages every field the world reads; after the leap only the stage, the pattern and its phase and end (K and T drift at every tier visit there, and the world reads them only at its own sparse ticks), so a star-age world takes a row a pattern, not a row a step. P is never read. Decided turning points write a row in every stage. */
const HOME_FIELDS = ['stage', 'need', 'banked', 'bankedAt', 'growth', 'damage', 'damageAt', 'K', 'T', 'pattern', 'phase', 'patternEnd', 'stageYear'] as const
const STAR_FIELDS = ['stage', 'pattern', 'phase', 'patternEnd', 'stageYear'] as const

/* A civ founded by minds on a world of its own: the only kind with a home world (a breakaway's capital is a colony world, design 2.5). */
export const isHomeCiv = (civ: Civ): boolean => civ.parent < 0 && civ.slot >= 0 && civ.home >= 0

/* The last civ row of a record (a queued land row is not one: it leaves every civ column as it was). */
function lastRow(record: WorldRecord): number[] {
  const q = record.world.queue
  for (let i = q.length - 1; i >= 0; i--) {
    if (!isLandRow(q[i])) {
      return q[i]
    }
  }
  return record.world.row
}

function changed(prev: number[], civ: Civ): boolean {
  const fields = civ.stage >= STAGE.starfaring && civ.stage !== STAGE.ended && prev[COL.stage] >= STAGE.starfaring ? STAR_FIELDS : HOME_FIELDS
  for (const f of fields) {
    if (prev[COL[f]] !== civ[f]) {
      return true
    }
  }
  return false
}

export function push(region: Region, state: WorldsState, record: WorldRecord, row: number[]): void {
  pushRow(record.world, row)
  if (row[COL.year] < owedMemo(state)) {
    setOwedMemo(state, row[COL.year])
  }
  countScript(region, 'rows', 1)
  rowTapOf(region)?.(record, record.world.queue[record.world.queue.length - 1])
}

/* A live civ no longer seated on its birth world (the world fell under a star-age civ, which lives on elsewhere or seatless): the world reads it as an ending, cause worldLost, and freezes into its ruins (design 3.4). */
function away(civ: Civ): boolean {
  return civ.stage !== STAGE.ended && civ.seatLight !== undefined && (civ.seatLight !== civ.home || civ.seatSlot !== civ.slot)
}

function asSeen(civ: Civ): Civ {
  return away(civ) ? { ...civ, stage: STAGE.ended, cause: END.worldLost } : civ
}

/* A civ that lost its birth world and took it back (a starfaring people's `worldSafe`, or a seatless one's reseat): it lives, it is seated on its birth world, and the latest record it has is the one that ended when the world was lost. The state alone says so, so an older save heals the same way a fresh run does. */
function resettled(state: WorldsState, record: WorldRecord, civ: Civ): boolean {
  return record.ended >= 0 && civ.stage !== STAGE.ended && !away(civ) && recordOfCiv(state, civ.id) === record
}

/* One civ after a key, a hook or a command: a row when a field it writes on changed (the stage that ends it last of all). A record that has ended is not reopened: a people back on the world it lost gets a fresh record on it (adopt), which follows the ended one in the world's chain. */
export function checkCiv(region: Region, state: WorldsState, w: CivWorld, record: WorldRecord, live: Civ, year: number): void {
  if (record.ended >= 0) {
    if (resettled(state, record, live)) {
      adopt(region, state, w, live, year)
      countScript(region, 'resettles', 1)
    }
    return
  }
  const civ = asSeen(live)
  const prev = lastRow(record)
  const done = decidedOf(civ)
  if (done === record.decided && !changed(prev, civ)) {
    return
  }
  const row = rowOf(prev, civ, done - record.decided, year)
  record.decided = done
  if (civ.stage === STAGE.ended) {
    record.ended = year
  }
  push(region, state, record, row)
}

/* Every live record's civ (a hook, a command, a founding, or the pass after the civ tier). */
export function checkAll(region: Region, state: WorldsState, w: CivWorld, year: number): void {
  for (const record of state.records) {
    const civ = w.civs[record.civ]
    if (record.ended < 0 || civ.stage !== STAGE.ended) {
      checkCiv(region, state, w, record, civ, year)
    }
  }
}

export function planetOf(seed: number, sysId: number, slot: number): PlanetSpec {
  const planets = specFor(seed, sysId).planets
  return planets.find((p) => p.index === slot) ?? planets[Math.min(slot, planets.length - 1)]
}

/* The land key from the state the region holds (the host's light, the record's traits and climate word): captured at the founding, and read again by landWatch.ts, which queues a land row when its text changes, so every schedule and a resume build the same land. */
export function landKeyOf(region: Region, w: CivWorld, civ: Civ): LandKey {
  const sysId = w.graph.sys[civ.home]
  const planet = planetOf(region.seed, sysId, civ.slot)
  const hostId = civStateOf(region).host[civ.home] ?? -1
  const index = hostId < 0 ? -1 : region.bodies.indexOf(hostId)
  const record = index < 0 ? undefined : region.component<SystemRecord>(SYSTEM_COMPONENT).get(hostId)
  const facts = record === undefined ? undefined : hostFacts(region, index, record)
  const light = facts?.light ?? habitabilityLight(index < 0 ? 1 : region.bodies.mass[index])
  const inputs = globeInputsOf(starSystemSeed(region.seed, sysId), planet, light, record?.traits ?? 0, record?.hand?.climate ?? 0)
  return { sysId, slot: civ.slot, seed: inputs.seed, cls: inputs.cls, wet: inputs.wet ? 1 : 0, bare: inputs.bare ? 1 : 0, tempK: inputs.tempK, under: civ.ice ? 1 : 0 }
}

/* The land key of a live world now, or null when its host star is not in the universe (a gone host has no light to read: the land stays as it is). */
export function liveLandKey(region: Region, w: CivWorld, civ: Civ): LandKey | null {
  const hostId = civStateOf(region).host[civ.home] ?? -1
  return hostId < 0 || region.bodies.indexOf(hostId) < 0 ? null : landKeyOf(region, w, civ)
}

/* The globe inputs a land key stands for: the generated planet with the key's wet and bare state. */
export function inputsOfKey(worldSeed: number, key: LandKey): GlobeInputs {
  const base = planetOf(worldSeed, key.sysId, key.slot)
  const planet: PlanetSpec = key.bare === 1 ? { ...base, wet: key.wet === 1, bare: true } : { ...base, wet: key.wet === 1, bare: undefined }
  return { seed: key.seed, cls: key.cls as GlobeInputs['cls'], wet: key.wet === 1, bare: key.bare === 1, tempK: key.tempK, tilt: axialTiltRad(key.seed), planet }
}

/* The latest record that has ended on this world (its greatest ended year, ties to the higher id), whose id a new record points at. */
function latestEnded(state: WorldsState, key: LandKey): WorldRecord | undefined {
  let found: WorldRecord | undefined
  for (const record of state.records) {
    if (record.ended >= 0 && record.key.sysId === key.sysId && record.key.slot === key.slot && (found === undefined || record.ended > found.ended || (record.ended === found.ended && recordIdOf(record) > recordIdOf(found)))) {
      found = record
    }
  }
  return found
}

/* A home world's record at `year`: its land key and its world, whose first row is the civ as it stands; when the world had a people before, `prev` names the latest record that ended there (LB-132 slice B). A civ that already has a record (it lost this world and resettled it) takes a fresh id, so the chain can name both. */
export function adopt(region: Region, state: WorldsState, w: CivWorld, civ: Civ, year: number): void {
  const key = landKeyOf(region, w, civ)
  const world = createWorldState(key.seed, civ.id, civ.ice === 1)
  world.landKey = landKeyText(key)
  const record: WorldRecord = { civ: civ.id, key, decided: decidedOf(civ), ended: civ.stage === STAGE.ended ? year : -1, world }
  const before = latestEnded(state, key)
  if (before !== undefined) {
    record.prev = recordIdOf(before)
  }
  if (recordOfCiv(state, civ.id) !== undefined) {
    record.rid = takeRecordId(state)
  }
  addRecord(state, record)
  push(region, state, record, rowOf(null, civ, 0, year))
}

function adoptNew(region: Region, state: WorldsState, w: CivWorld, year: number): void {
  while (state.seen < w.civs.length) {
    const civ = w.civs[state.seen++]
    if (isHomeCiv(civ) && civ.stage !== STAGE.ended && recordOfCiv(state, civ.id) === undefined) {
      adopt(region, state, w, civ, year)
    }
  }
}

/* The first read of a civ world: a state with no anchor (a fresh universe, or an older save without worlds) is anchored, and every live minds civ it already holds, still on its birth world, gets its record at the load year, at its current stage. */
function anchor(region: Region, w: CivWorld): void {
  const state = worldsStateOf(region)
  liveOf(state)
  if (state.anchored) {
    return
  }
  state.anchored = true
  state.seen = w.civs.length
  for (const id of w.live) {
    const civ = w.civs[id]
    if (isHomeCiv(civ) && asSeen(civ) === civ) {
      adopt(region, state, w, civ, w.civYear)
    }
  }
}

/* The reader the civs feature puts on its world (civs/state.ts setCivScript). */
export function worldScriptFor(region: Region): (w: CivWorld) => CivScript {
  return (w) => {
    anchor(region, w)
    return (world, year, civ) => {
      countScript(region, 'calls', 1)
      const state = worldsStateOf(region)
      adoptNew(region, state, world, year)
      if (civ !== undefined && civ >= 0) {
        const record = recordOfCiv(state, civ)
        if (record !== undefined) {
          checkCiv(region, state, world, record, world.civs[civ], year)
        }
        return
      }
      checkAll(region, state, world, year)
    }
  }
}
