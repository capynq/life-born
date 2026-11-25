import type { Region } from '../../engine/region'
import { CIV, KEY, STAGE, TP_COUNT } from '../../systems/civ/config'
import { lightDist } from '../../systems/civ/graph'
import { ROW } from '../../systems/civ/heap'
import type { Civ, CivWorld } from '../../systems/civ/types'
import { coverAt } from '../../systems/civ/vars'
import { isWatched } from '../../systems/civ/turns'
import { civStampOf } from './events'
import { civStateOf } from './state'
import { CIVS_ID, type CivState } from './types'

/* The frame's civ tables (design 3.6), Float64 rows. Years are world-years since the bang; lights and homes go out as sysIds and host body ids, never graph indices. */
export const CIV_ROW_COLUMNS = 19
export const CIV_EPITAPH_COLUMNS = 6
export const CIV_ASK_COLUMNS = 5
export const CIV_LIGHT_COLUMNS = 11
export const CIV_SHIP_COLUMNS = 6
export const CIV_SHIP_MAX = 256
/* civRows flags; civLights flags add MARK to the model's (short 1, faction 2, capital 4) for a probe mark; civShips kinds. */
export const CIV_FLAG = { watched: 1, ice: 2, asking: 4 } as const
export const CIV_MARK = 8
export const SHIP_KIND = { colony: 0, replicator: 1, voyager: 2 } as const

const MAX_STALE_STEPS = 30
const YEARS_PER_UNIT = (CIV.pcPerUnit * CIV.lyPerPc) / CIV.shipC
const PROBE_PACK = 16

export interface CivTables {
  civRows: Float64Array
  civEpitaphs: Float64Array
  civAsks: Float64Array
  civLights: Float64Array
  civShips: Float64Array
}

/* Fresh arrays every call: the frame transfers its buffers, so no two frames may share one. */
const empty = (): CivTables => ({ civRows: new Float64Array(0), civEpitaphs: new Float64Array(0), civAsks: new Float64Array(0), civLights: new Float64Array(0), civShips: new Float64Array(0) })

function tpMask(civ: Civ): number {
  let mask = 0
  for (let tp = 0; tp < TP_COUNT; tp++) {
    if (civ.tpState[tp] > 0) {
      mask |= 1 << tp
    }
    if (civ.tpState[tp] === 2) {
      mask |= 1 << (tp + 8)
    }
  }
  return mask
}

function rowsOf(state: CivState, w: CivWorld): Float64Array {
  const out = new Float64Array(w.live.length * CIV_ROW_COLUMNS)
  const g = w.graph
  w.live.forEach((id, k) => {
    const civ = w.civs[id]
    const asking = w.asks.some((ask) => ask.civ === id)
    const flags = (isWatched(w, civ) ? CIV_FLAG.watched : 0) | (civ.ice ? CIV_FLAG.ice : 0) | (asking ? CIV_FLAG.asking : 0)
    const home = civ.stage <= STAGE.spacefaring ? coverAt(civ, w.civYear) : civ.C
    out.set([id, civ.parent, state.host[civ.home], civ.slot, civ.capital < 0 ? -1 : g.sys[civ.capital], civ.galaxy, civ.stage, civ.stageYear, civ.born, civ.lights, civ.peak, tpMask(civ), flags, civ.pattern, civ.patternStart, civ.K, civ.P, civ.C, home], k * CIV_ROW_COLUMNS)
  })
  return out
}

function epitaphsOf(w: CivWorld): Float64Array {
  const ended = w.civs.filter((civ) => civ.stage === STAGE.ended)
  const out = new Float64Array(ended.length * CIV_EPITAPH_COLUMNS)
  ended.forEach((civ, k) => out.set([civ.id, w.graph.sys[civ.home], civ.born, civ.ended, civ.cause, civ.peak], k * CIV_EPITAPH_COLUMNS))
  return out
}

function asksOf(w: CivWorld): Float64Array {
  const out = new Float64Array(w.asks.length * CIV_ASK_COLUMNS)
  w.asks.forEach((ask, k) => out.set([ask.civ, ask.tp, w.civs[ask.civ].tpCause[ask.tp], ask.opened, ask.deadline], k * CIV_ASK_COLUMNS))
  return out
}

function lightsOf(state: CivState, w: CivWorld): Float64Array {
  const t = w.lights
  const g = w.graph
  let marks = 0
  for (const lights of w.marks.values()) {
    marks += lights.length
  }
  const out = new Float64Array((t.count + marks) * CIV_LIGHT_COLUMNS)
  for (let s = 0; s < t.count; s++) {
    const light = t.light[s]
    const o = s * CIV_LIGHT_COLUMNS
    out.set([g.sys[light], state.host[light], t.civ[s], t.share[s], t.stock[s], t.since[s], t.flags[s]], o)
    for (let k = 0; k < CIV.links; k++) {
      const j = t.links[s * CIV.links + k]
      out[o + 7 + k] = j < 0 ? -1 : g.sys[j]
    }
  }
  let row = t.count
  for (const [maker, lights] of [...w.marks].sort((a, b) => a[0] - b[0])) {
    for (const light of lights) {
      out.set([g.sys[light], state.host[light], maker, 0, 0, -1, CIV_MARK, -1, -1, -1, -1], row * CIV_LIGHT_COLUMNS)
      row++
    }
  }
  return out
}

/* Ships and probes in flight, the CIV_SHIP_MAX soonest arrivals: colony ships from their settle keys (arrival is the key less the settle delay), probes from their arrival keys. Launch years come back from the flight time on today's graph. */
function shipsOf(w: CivWorld): Float64Array {
  const g = w.graph
  const r = w.heap.rows
  const found: number[][] = []
  for (let i = 0; i < w.heap.size; i++) {
    const o = i * ROW
    const kind = r[o + 3]
    if (kind === KEY.settle) {
      const from = r[o + 5]
      const to = r[o + 6]
      const arrive = r[o] - CIV.settleDelay
      found.push([r[o + 4], g.sys[from], g.sys[to], arrive - Math.round(lightDist(g, from, to) * YEARS_PER_UNIT), arrive, SHIP_KIND.colony, r[o + 2]])
    } else if (kind === KEY.probe) {
      const packed = r[o + 6]
      const from = Math.floor(packed / PROBE_PACK) - 1
      const to = r[o + 5]
      const replicator = packed % 2 === 1
      const speed = replicator ? CIV.probeC : CIV.voyagerC
      const flight = Math.round((lightDist(g, from, to) * CIV.pcPerUnit * CIV.lyPerPc) / speed)
      found.push([r[o + 4], g.sys[from], g.sys[to], r[o] - flight, r[o], replicator ? SHIP_KIND.replicator : SHIP_KIND.voyager, r[o + 2]])
    }
  }
  found.sort((a, b) => a[4] - b[4] || a[6] - b[6])
  const kept = found.slice(0, CIV_SHIP_MAX)
  const out = new Float64Array(kept.length * CIV_SHIP_COLUMNS)
  kept.forEach((ship, k) => out.set(ship.slice(0, CIV_SHIP_COLUMNS), k * CIV_SHIP_COLUMNS))
  return out
}

interface Cache {
  tables: CivTables
  stamp: number
  steps: number
  year: number
}

const caches = new WeakMap<Region, Cache>()

/* The civ tables for a frame, copied (the page takes the buffers). Rebuilt when the stamp moved (a model event or a refresh), the loop's year moved at a slow pace, or a game-second of steps passed (shares and stocks drift every step). */
export function civFrame(region: Region): CivTables {
  if (!region.installed.includes(CIVS_ID)) {
    return empty()
  }
  const state = civStateOf(region)
  const w = state.world
  if (w === null) {
    return empty()
  }
  const stamp = civStampOf(region)
  let cache = caches.get(region)
  if (cache === undefined || cache.stamp !== stamp || (cache.year !== w.civYear && cache.steps === region.steps) || region.steps < cache.steps || region.steps - cache.steps >= MAX_STALE_STEPS) {
    cache = { tables: { civRows: rowsOf(state, w), civEpitaphs: epitaphsOf(w), civAsks: asksOf(w), civLights: lightsOf(state, w), civShips: shipsOf(w) }, stamp, steps: region.steps, year: w.civYear }
    caches.set(region, cache)
  }
  const t = cache.tables
  return { civRows: t.civRows.slice(), civEpitaphs: t.civEpitaphs.slice(), civAsks: t.civAsks.slice(), civLights: t.civLights.slice(), civShips: t.civShips.slice() }
}
