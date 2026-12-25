import type { Region } from '../../engine/region'
import { CIV, END, KEY, LAUNCH_LOG, OPTION, STAGE, TP, TP_COUNT } from '../../systems/civ/config'
import { recentLaunches } from '../../systems/civ/launches'
import { ringOf } from '../../systems/civ/ring'
import { ROW } from '../../systems/civ/heap'
import type { Civ, CivWorld } from '../../systems/civ/types'
import { coverAt } from '../../systems/civ/vars'
import { mayAsk, watchKey } from '../../systems/civ/askers'
import { duskWithin, endDates } from '../../systems/civ/ends'
import { meanStocks, trendOf } from '../../systems/civ/trend'
import { colonySlotOf, NO_SLOT } from './colony'
import { civStampOf } from './events'
import { civStateOf } from './state'
import { foeOf } from './foes'
import { sunsetNear } from './sunset'
import { CIVS_ID, TWILIGHT_YEARS, type CivState } from './types'

/* The frame's civ tables (design 3.6), Float64 rows. A civRows row ends with the seat world's host and slot (the birth world while unmoved, -1 while seatless) and the lost world's host, slot and the year it was lost (-1 for none; the year is -1 once the civ returned), then the home world's ring at the build's year (0 to 1, systems/civ/ring.ts, 0 for a civ with no home world; habitats are floor(ring x 12)), then its home sysId, which never changes (a breakaway's is the light it began on), so a people whose home star is gone still says where it came from, then how many stars it ever lost to another people's force, so that one taken is told from one let go and claimed, then the galaxy key it was born in, which its map colour is dealt from, where unity and wealth are heading, change per Myr (trend.ts), then the years left to an end already fixed (ends.ts endDates), -1 while none is, and last the civ they are at war with among the stars (foes.ts), -1 for none. A civEpitaphs row is one ended civ: id, home sysId, the years it was born and ended, why, its peak lights, then what stays true of where it came from, read from the civ the model keeps for good: the civ it broke away from (-1 for none), its birth world's slot (-1 for a breakaway), whether it lived under the ice and whether it reached the stars (born starfaring as a breakaway, or ever set out: the replicators of startReplicating), the civ it joined (-1 for none), so that one that went over in peace is told from one that was brought down, then whether it ascended at its brink, so that one that went on is told from one that died out, and last the galaxy key it was born in. A civLights row is sysId, host, civ, share, stock, since, flags, four links, then the planet slot the colony shows on (colony.ts, -1 for none and for a probe mark), then four trade flows, one per link in the same order: the stock moved along that link per year, the average of its last visits (trade.ts), positive away from this light and 0 for no link, a quiet link and a probe mark. A lane listed from both ends carries one entry at each; both move stock the same way, so its total from A to B is A's entry minus B's. Years are world-years since the bang; lights and homes go out as sysIds and host body ids, never graph indices. */
export const CIV_ROW_COLUMNS = 32
export const CIV_EPITAPH_COLUMNS = 13
export const CIV_ASK_COLUMNS = 5
export const CIV_LIGHT_COLUMNS = 16
export const CIV_SHIP_COLUMNS = 6
export const CIV_SHIP_MAX = 256
/* civRows flags; civLights flags add MARK to the model's (short 1, faction 2, capital 4) for a probe mark; civShips kinds. */
export const CIV_FLAG = { mayAsk: 1, ice: 2, asking: 4, endured: 8, sunEnds: 16, twilight: 32, savedHome: 64, after: 128 } as const
export const CIV_MARK = 8
export const SHIP_KIND = { colony: 0, replicator: 1, voyager: 2 } as const

const MAX_STALE_STEPS = 30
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

/* A24: its dusk is near (`dusking`, ends.ts duskWithin). Only among the stars, where the dusk is a brink. */
function twilight(civ: Civ, dusking: ReadonlySet<number>): boolean {
  return (civ.stage === STAGE.starfaring || civ.stage === STAGE.inward) && dusking.has(civ.id)
}

function flagsOf(w: CivWorld, civ: Civ, asking: boolean, sunEnds: boolean, dusking: ReadonlySet<number>): number {
  const savedHome = w.watch.size > 0 && civ.slot >= 0 && w.watch.has(watchKey(w, civ))
  return (savedHome ? CIV_FLAG.savedHome : 0) | (mayAsk(w, civ.id) ? CIV_FLAG.mayAsk : 0) | (civ.ice ? CIV_FLAG.ice : 0) | (asking ? CIV_FLAG.asking : 0) | (civ.endured === 1 ? CIV_FLAG.endured : 0) | (sunEnds ? CIV_FLAG.sunEnds : 0) | (twilight(civ, dusking) ? CIV_FLAG.twilight : 0) | (civ.pattern >= 0 && civ.phase === 1 ? CIV_FLAG.after : 0)
}

/* `sunsets`: the live civs whose home world is ending (sunset.ts). */
export function rowsOf(state: Pick<CivState, 'host'>, w: CivWorld, sunsets: ReadonlySet<number> = new Set()): Float64Array {
  const out = new Float64Array(w.live.length * CIV_ROW_COLUMNS)
  const g = w.graph
  const asking = new Set<number>()
  for (const ask of w.asks) {
    asking.add(ask.civ)
  }
  const stocks = meanStocks(w)
  const fixed = endDates(w)
  const dusking = duskWithin(w, TWILIGHT_YEARS)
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
    out[o + 12] = flagsOf(w, civ, asking.has(id), sunsets.has(id), dusking)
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
    out[o + 25] = g.sys[civ.home]
    out[o + 26] = civ.lostConflict
    out[o + 27] = civ.birthGalaxy
    const trend = trendOf(civ, stocks[id])
    out[o + 28] = trend.dK
    out[o + 29] = trend.dP
    const end = fixed.get(id)
    out[o + 30] = end === undefined ? -1 : Math.max(0, end - w.civYear)
    out[o + 31] = foeOf(w, id)
    o += CIV_ROW_COLUMNS
  }
  return out
}

function endedCount(w: CivWorld): number {
  return w.civs.length - w.live.length
}

/* An ended civ whose brink was decided by the ascent. */
const ascended = (civ: Civ): boolean => civ.cause === END.self && civ.tpState[TP.brink] === 3 && civ.tpOutcome[TP.brink] === OPTION.ascend

export function epitaphsOf(w: CivWorld): Float64Array {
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
    out[o + 6] = civ.parent
    out[o + 7] = civ.slot
    out[o + 8] = civ.ice
    out[o + 9] = civ.parent >= 0 || civ.replicating === 1 ? 1 : 0
    out[o + 10] = civ.joined
    out[o + 11] = ascended(civ) ? 1 : 0
    out[o + 12] = civ.birthGalaxy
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
    for (let k = 0; k < CIV.links; k++) {
      out[o + 12 + k] = t.flow[s * CIV.links + k]
    }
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

/* The ships and probes the page draws: first those in flight now, the CIV_SHIP_MAX soonest arrivals by (arrival, seq): colony ships from their settle keys (arrival is the key less the settle delay), probes from their arrival keys. Each row's launch is the year its key recorded when the ship set out (a probe's after its build pause), so launch <= civYear holds for every row: a probe still being built and a ship keyed before the launch was recorded are left out. Then, after them, the recent-launch log's ships that have landed (arrive < civYear, launched within LAUNCH_LOG.seconds game-s, the newest LAUNCH_LOG.cap), which no heap row carries any more, since a flight is 0.01 to 0.23 game-s and the heap has dropped it. A launch is one row in either place, never both (in flight: the heap; landed: the log). */
export function shipsOf(w: CivWorld): Float64Array {
  const g = w.graph
  const r = w.heap.rows
  const now = w.civYear
  const at: number[] = []
  const arrival = (o: number): number => (r[o + 3] === KEY.settle ? r[o] - CIV.settleDelay : r[o])
  for (let i = 0; i < w.heap.size; i++) {
    const o = i * ROW
    const kind = r[o + 3]
    if ((kind === KEY.settle || kind === KEY.probe) && r[o + 7] >= 0 && r[o + 7] <= now && arrival(o) >= now) {
      at.push(o)
    }
  }
  at.sort((a, b) => arrival(a) - arrival(b) || r[a + 2] - r[b + 2])
  const flying = Math.min(at.length, CIV_SHIP_MAX)
  const landed = recentLaunches(w, now, LAUNCH_LOG.cap)
  const out = new Float64Array((flying + landed.length) * CIV_SHIP_COLUMNS)
  for (let k = 0; k < flying; k++) {
    const o = at[k]
    const q = k * CIV_SHIP_COLUMNS
    out[q] = r[o + 4]
    out[q + 3] = r[o + 7]
    out[q + 4] = arrival(o)
    if (r[o + 3] === KEY.settle) {
      out[q + 1] = g.sys[r[o + 5]]
      out[q + 2] = g.sys[r[o + 6]]
      out[q + 5] = SHIP_KIND.colony
    } else {
      const packed = r[o + 6]
      out[q + 1] = g.sys[Math.floor(packed / PROBE_PACK) - 1]
      out[q + 2] = g.sys[r[o + 5]]
      out[q + 5] = packed % 2 === 1 ? SHIP_KIND.replicator : SHIP_KIND.voyager
    }
  }
  for (let k = 0; k < landed.length; k++) {
    const l = landed[k]
    out.set([l.civ, l.from, l.to, l.launch, l.arrive, l.kind], (flying + k) * CIV_SHIP_COLUMNS)
  }
  return out
}

interface Cache {
  tables: CivTables
  stamp: number
  steps: number
  year: number
  ended: number
  shipsSteps: number
  shipsYear: number
  sunsets: ReadonlySet<number>
  sunsetSteps: number
}

const caches = new WeakMap<Region, Cache>()

/* The home worlds that are ending are read once a game-second, not at each rebuild: a warning 100 Myr ahead does not move faster, and each one reads a host's light curve. */
function sunsetsOf(region: Region, state: CivState, w: CivWorld, last: Cache | undefined): Pick<Cache, 'sunsets' | 'sunsetSteps'> {
  if (last !== undefined && region.steps >= last.sunsetSteps && region.steps - last.sunsetSteps < MAX_STALE_STEPS) {
    return last
  }
  return { sunsets: new Set(w.live.filter((id) => sunsetNear(region, state, w.civs[id]))), sunsetSteps: region.steps }
}

/* The civ tables for a frame, copied (the page takes the buffers). Rebuilt when the stamp moved (a shown model event or a refresh), the loop's year moved at a slow pace, or a game-second of steps passed (shares and stocks drift every step); the epitaphs only when a civ ended, since an ended civ's row never changes; the ships every step, since a flight ends between rebuilds. */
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
    const { sunsets, sunsetSteps } = sunsetsOf(region, state, w, cache)
    cache = { sunsets, sunsetSteps, tables: { civRows: rowsOf(state, w, sunsets), civEpitaphs: epitaphs, civAsks: asksOf(w), civLights: lightsOf(region, state, w), civShips: shipsOf(w) }, stamp, steps: region.steps, year: w.civYear, ended, shipsSteps: region.steps, shipsYear: w.civYear }
    caches.set(region, cache)
  } else if (cache.shipsSteps !== region.steps || cache.shipsYear !== w.civYear) {
    cache.tables.civShips = shipsOf(w)
    cache.shipsSteps = region.steps
    cache.shipsYear = w.civYear
  }
  const t = cache.tables
  return { civRows: t.civRows.slice(), civEpitaphs: t.civEpitaphs.slice(), civAsks: t.civAsks.slice(), civLights: t.civLights.slice(), civShips: t.civShips.slice() }
}
