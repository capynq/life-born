import type { Region } from '../../engine/region'
import { CIV, KEY, STAGE, TP_COUNT } from '../../systems/civ/config'
import { lightDist } from '../../systems/civ/graph'
import { ringOf } from '../../systems/civ/ring'
import { ROW } from '../../systems/civ/heap'
import type { Civ, CivWorld } from '../../systems/civ/types'
import { coverAt } from '../../systems/civ/vars'
import { isWatched } from '../../systems/civ/turns'
import { colonySlotOf, NO_SLOT } from './colony'
import { civStampOf } from './events'
import { civStateOf } from './state'
import { CIVS_ID, type CivState } from './types'

/* The frame's civ tables (design 3.6), Float64 rows. A civRows row ends with the seat world's host and slot (the birth world while unmoved, -1 while seatless) and the lost world's host, slot and the year it was lost (-1 for none; the year is -1 once the civ returned), then the home world's ring at the build's year (0 to 1, systems/civ/ring.ts, 0 for a civ with no home world; habitats are floor(ring x 12)). A civLights row is sysId, host, civ, share, stock, since, flags, four links, then the planet slot the colony shows on (colony.ts, -1 for none and for a probe mark). Years are world-years since the bang; lights and homes go out as sysIds and host body ids, never graph indices. */
export const CIV_ROW_COLUMNS = 25
export const CIV_EPITAPH_COLUMNS = 6
export const CIV_ASK_COLUMNS = 5
export const CIV_LIGHT_COLUMNS = 12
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
  const asking = new Set<number>()
  for (const ask of w.asks) {
    asking.add(ask.civ)
  }
  const watching = w.watch.size > 0
  let o = 0
  for (const id of w.live) {
    const civ = w.civs[id]
    out[o] = id
    out[o + 1] = civ.parent
    out[o + 2] = state.host[civ.home]
    out[o + 3] = civ.slot
    out[o + 4] = civ.capital < 0 ? -1 : g.sys[civ.capital]
    out[o + 5] = civ.galaxy
    out[o + 6] = civ.stage
    out[o + 7] = civ.stageYear
    out[o + 8] = civ.born
    out[o + 9] = civ.lights
    out[o + 10] = civ.peak
    out[o + 11] = tpMask(civ)
    out[o + 12] = (watching && isWatched(w, civ) ? CIV_FLAG.watched : 0) | (civ.ice ? CIV_FLAG.ice : 0) | (asking.has(id) ? CIV_FLAG.asking : 0)
    out[o + 13] = civ.pattern
    out[o + 14] = civ.patternStart
    out[o + 15] = civ.K
    out[o + 16] = civ.P
    out[o + 17] = civ.C
    out[o + 18] = civ.stage <= STAGE.spacefaring ? coverAt(civ, w.civYear) : civ.C
    const seatLight = civ.seatLight ?? civ.home
    out[o + 19] = seatLight < 0 ? -1 : state.host[seatLight]
    out[o + 20] = seatLight < 0 ? -1 : (civ.seatSlot ?? civ.slot)
    out[o + 21] = civ.lostLight === undefined ? -1 : state.host[civ.lostLight]
    out[o + 22] = civ.lostSlot ?? -1
    out[o + 23] = civ.lostAt ?? -1
    out[o + 24] = civ.parent < 0 && civ.slot >= 0 ? ringOf(civ, w.civYear) : 0
    o += CIV_ROW_COLUMNS
  }
  return out
}

function endedCount(w: CivWorld): number {
  return w.civs.length - w.live.length
}

function epitaphsOf(w: CivWorld): Float64Array {
  const out = new Float64Array(endedCount(w) * CIV_EPITAPH_COLUMNS)
  let o = 0
  for (const civ of w.civs) {
    if (civ.stage !== STAGE.ended) {
      continue
    }
    out[o] = civ.id
    out[o + 1] = w.graph.sys[civ.home]
    out[o + 2] = civ.born
    out[o + 3] = civ.ended
    out[o + 4] = civ.cause
    out[o + 5] = civ.peak
    o += CIV_EPITAPH_COLUMNS
  }
  return o === out.length ? out : out.slice(0, o)
}

function asksOf(w: CivWorld): Float64Array {
  const out = new Float64Array(w.asks.length * CIV_ASK_COLUMNS)
  w.asks.forEach((ask, k) => out.set([ask.civ, ask.tp, w.civs[ask.civ].tpCause[ask.tp], ask.opened, ask.deadline], k * CIV_ASK_COLUMNS))
  return out
}

function lightsOf(region: Region, state: CivState, w: CivWorld): Float64Array {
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
    out[o] = g.sys[light]
    out[o + 1] = state.host[light]
    out[o + 2] = t.civ[s]
    out[o + 3] = t.share[s]
    out[o + 4] = t.stock[s]
    out[o + 5] = t.since[s]
    out[o + 6] = t.flags[s]
    for (let k = 0; k < CIV.links; k++) {
      const j = t.links[s * CIV.links + k]
      out[o + 7 + k] = j < 0 ? -1 : g.sys[j]
    }
    out[o + 11] = colonySlotOf(region, state, w, light, t.civ[s])
  }
  let o = t.count * CIV_LIGHT_COLUMNS
  for (const [maker, lights] of [...w.marks].sort((a, b) => a[0] - b[0])) {
    for (const light of lights) {
      out[o] = g.sys[light]
      out[o + 1] = state.host[light]
      out[o + 2] = maker
      out[o + 5] = -1
      out[o + 6] = CIV_MARK
      out[o + 7] = -1
      out[o + 8] = -1
      out[o + 9] = -1
      out[o + 10] = -1
      out[o + 11] = NO_SLOT
      o += CIV_LIGHT_COLUMNS
    }
  }
  return out
}

/* Ships and probes in flight, the CIV_SHIP_MAX soonest arrivals by (arrival, seq): colony ships from their settle keys (arrival is the key less the settle delay), probes from their arrival keys. Launch years come back from the flight time on today's graph, for the kept rows only. */
function shipsOf(w: CivWorld): Float64Array {
  const g = w.graph
  const r = w.heap.rows
  const at: number[] = []
  for (let i = 0; i < w.heap.size; i++) {
    const kind = r[i * ROW + 3]
    if (kind === KEY.settle || kind === KEY.probe) {
      at.push(i * ROW)
    }
  }
  const arrival = (o: number): number => (r[o + 3] === KEY.settle ? r[o] - CIV.settleDelay : r[o])
  at.sort((a, b) => arrival(a) - arrival(b) || r[a + 2] - r[b + 2])
  const kept = Math.min(at.length, CIV_SHIP_MAX)
  const out = new Float64Array(kept * CIV_SHIP_COLUMNS)
  for (let k = 0; k < kept; k++) {
    const o = at[k]
    const q = k * CIV_SHIP_COLUMNS
    out[q] = r[o + 4]
    if (r[o + 3] === KEY.settle) {
      const from = r[o + 5]
      const to = r[o + 6]
      const arrive = r[o] - CIV.settleDelay
      out[q + 1] = g.sys[from]
      out[q + 2] = g.sys[to]
      out[q + 3] = arrive - Math.round(lightDist(g, from, to) * YEARS_PER_UNIT)
      out[q + 4] = arrive
      out[q + 5] = SHIP_KIND.colony
    } else {
      const packed = r[o + 6]
      const from = Math.floor(packed / PROBE_PACK) - 1
      const to = r[o + 5]
      const replicator = packed % 2 === 1
      const speed = replicator ? CIV.probeC : CIV.voyagerC
      const flight = Math.round((lightDist(g, from, to) * CIV.pcPerUnit * CIV.lyPerPc) / speed)
      out[q + 1] = g.sys[from]
      out[q + 2] = g.sys[to]
      out[q + 3] = r[o] - flight
      out[q + 4] = r[o]
      out[q + 5] = replicator ? SHIP_KIND.replicator : SHIP_KIND.voyager
    }
  }
  return out
}

interface Cache {
  tables: CivTables
  stamp: number
  steps: number
  year: number
  ended: number
}

const caches = new WeakMap<Region, Cache>()

/* The civ tables for a frame, copied (the page takes the buffers). Rebuilt when the stamp moved (a shown model event or a refresh), the loop's year moved at a slow pace, or a game-second of steps passed (shares and stocks drift every step); the epitaphs only when a civ ended, since an ended civ's row never changes. */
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
    const ended = endedCount(w)
    const epitaphs = cache !== undefined && cache.ended === ended && region.steps >= cache.steps ? cache.tables.civEpitaphs : epitaphsOf(w)
    cache = { tables: { civRows: rowsOf(state, w), civEpitaphs: epitaphs, civAsks: asksOf(w), civLights: lightsOf(region, state, w), civShips: shipsOf(w) }, stamp, steps: region.steps, year: w.civYear, ended }
    caches.set(region, cache)
  }
  const t = cache.tables
  return { civRows: t.civRows.slice(), civEpitaphs: t.civEpitaphs.slice(), civAsks: t.civAsks.slice(), civLights: t.civLights.slice(), civShips: t.civShips.slice() }
}
