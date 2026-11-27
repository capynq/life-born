import { ERA, NO_CITY, PURPOSE, WORLD } from './config'
import type { Land } from './land'
import { cityById } from './state'
import type { WorldState } from './types'

/* Routes (design 4.7): roads between the towns of bordering regions, and from each port lanesPerPort sea lanes to the nearest coastal towns over the era's sea links. Derived from the city list whenever asked, never stored: the plague walks them and the lab draws them, so both see the same graph. */
export const LANES_PER_PORT = 2
export const ROUTE = { road: 0, lane: 1 } as const

export interface Routes {
  start: Int32Array
  to: Uint8Array
  kind: Uint8Array
}

const R = WORLD.regions
const pairs = new Int32Array(R * 32)
const near = new Int32Array(R)
const routes: Routes = { start: new Int32Array(R + 1), to: new Uint8Array(R * 32), kind: new Uint8Array(R * 32) }

function isPort(s: WorldState, r: number): boolean {
  const city = cityById(s, s.city[r])
  return city !== undefined && city.purpose === PURPOSE.port
}

/* The route graph of the live towns, as adjacency lists in region order (each pair both ways, a road winning over a lane). The returned arrays are reused by the next call. */
export function routesOf(s: WorldState, land: Land, era: number): Routes {
  let n = 0
  const sea = WORLD.seaReach[era]
  for (const r of land.habList) {
    if (s.city[r] === NO_CITY) {
      continue
    }
    for (let e = land.eStart[r]; e < land.eStart[r + 1]; e++) {
      const t = land.eTo[e]
      if (s.city[t] !== NO_CITY) {
        pairs[n++] = (r * R + t) * 2
      }
    }
    if (era < ERA.kingdoms || !isPort(s, r)) {
      continue
    }
    let k = 0
    for (let e = land.sStart[r]; e < land.sStart[r + 1] && k < near.length; e++) {
      const t = land.sTo[e]
      if (land.sDist[e] <= sea && s.city[t] !== NO_CITY && land.coast[t] > 0) {
        near[k++] = e
      }
    }
    const lanes = Array.from(near.subarray(0, k)).sort((x, y) => land.sDist[x] - land.sDist[y] || land.sTo[x] - land.sTo[y])
    for (let j = 0; j < lanes.length && j < LANES_PER_PORT; j++) {
      const t = land.sTo[lanes[j]]
      pairs[n++] = (r * R + t) * 2 + 1
      pairs[n++] = (t * R + r) * 2 + 1
    }
  }
  const sorted = pairs.subarray(0, n).sort()
  const start = routes.start
  start.fill(0)
  let m = 0
  let last = -1
  for (let i = 0; i < n; i++) {
    const key = sorted[i] >> 1
    if (key === last) {
      continue
    }
    last = key
    const a = Math.floor(key / R)
    routes.to[m] = key % R
    routes.kind[m] = sorted[i] & 1
    start[a + 1]++
    m++
  }
  for (let r = 0; r < R; r++) {
    start[r + 1] += start[r]
  }
  return routes
}
