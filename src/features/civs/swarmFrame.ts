import type { Region } from '../../engine/region'
import type { LightTable } from '../../systems/civ/lights'
import { swarmNow } from '../../systems/civ/swarm'
import type { CivWorld } from '../../systems/civ/types'
import { civStampOf } from './events'
import { civStateOf } from './state'
import { CIVS_ID } from './types'

/* The swarm table (world-sim design 6.1, W5), Float64 rows of SWARM_COLUMNS: the star's sysId, its host body id, the swarm at the build's year (a derelict's decay evaluated, never written), the civ that holds the light or -1 for a derelict, and since: the year the holder took the light, or the year a derelict was left. One row per light with a swarm. Rebuilt when the civ stamp moved, the loop's year moved at a slow pace, or SWARM_STALE_STEPS passed; sent only when rebuilt (otherwise empty, with the same stamp), as the world tables are. */
export const SWARM_COLUMNS = 5
export const SWARM_STALE_STEPS = 30

export interface SwarmTables {
  civSwarmStamp: number
  civSwarms: Float64Array
}

interface Sent {
  seq: number
  stamp: number
  steps: number
  year: number
}

const sent = new WeakMap<Region, Sent>()

export const emptySwarmTables = (): SwarmTables => ({ civSwarmStamp: 0, civSwarms: new Float64Array(0) })

/* A light with a swarm left and a host still in the universe. */
function shown(host: Int32Array, t: LightTable, light: number, year: number): boolean {
  return t.swarmAt[light] >= 0 && (host[light] ?? -1) >= 0 && swarmNow(t, light, year) > 0
}

export function swarmRowsOf(host: Int32Array, w: CivWorld, year: number): Float64Array {
  const t = w.lights
  const g = w.graph
  let n = 0
  for (let light = 0; light < g.n; light++) {
    if (shown(host, t, light, year)) {
      n++
    }
  }
  const out = new Float64Array(n * SWARM_COLUMNS)
  let o = 0
  for (let light = 0; light < g.n; light++) {
    if (!shown(host, t, light, year)) {
      continue
    }
    const swarm = swarmNow(t, light, year)
    const s = t.slotOf[light]
    out[o] = g.sys[light]
    out[o + 1] = host[light] ?? -1
    out[o + 2] = swarm
    out[o + 3] = t.owner[light]
    out[o + 4] = s >= 0 ? t.since[s] : t.swarmAt[light]
    o += SWARM_COLUMNS
  }
  return out
}

/* The swarm table for one frame: fresh arrays every call (the frame transfers its buffers). */
export function swarmFrame(region: Region): SwarmTables {
  const out = emptySwarmTables()
  if (!region.installed.includes(CIVS_ID)) {
    return out
  }
  const state = civStateOf(region)
  const w = state.world
  if (w === null) {
    return out
  }
  const stamp = civStampOf(region)
  let s = sent.get(region)
  if (s === undefined || s.stamp !== stamp || (s.year !== w.civYear && s.steps === region.steps) || region.steps < s.steps || region.steps - s.steps >= SWARM_STALE_STEPS) {
    s = { seq: (s?.seq ?? 0) + 1, stamp, steps: region.steps, year: w.civYear }
    sent.set(region, s)
    out.civSwarms = swarmRowsOf(state.host, w, w.civYear)
  }
  out.civSwarmStamp = s.seq
  return out
}
