import type { WorldMap, WorldRoute } from './worldMap'
import { CLASS_STEP, EXTRA_ROADS } from './worldRoads.constants'

/* The roads and sea lanes the globe shows (LB-133). The sim links every pair of neighbouring towns, a web that hides the cities, so the page keeps the ones that matter: the fewest links that still join every town the web joins (a greatest spanning forest), choosing big towns and short ways first, and then the strongest few of the rest. The towns count by size class, not by size, so a town that merely grows does not make the network jump. Both the drawn roads and the traffic on them read this one list, made once per map. */
const kept = new WeakMap<WorldMap, WorldRoute[]>()

/* A town's size class: village, town, city, great city. */
export function sizeClass(size: number): number {
  return size >= 40 ? 3 : size >= 4 ? 2 : size >= 0.3 ? 1 : 0
}

function arcOf(a: number, b: number, cols: number, rows: number): number {
  const latA = Math.PI / 2 - ((Math.floor(a / cols) + 0.5) / rows) * Math.PI
  const latB = Math.PI / 2 - ((Math.floor(b / cols) + 0.5) / rows) * Math.PI
  const dLon = (((a % cols) - (b % cols)) / cols) * Math.PI * 2
  return Math.acos(Math.max(-1, Math.min(1, Math.sin(latA) * Math.sin(latB) + Math.cos(latA) * Math.cos(latB) * Math.cos(dLon))))
}

export function mainRoads(map: WorldMap): readonly WorldRoute[] {
  const known = kept.get(map)
  if (known !== undefined) {
    return known
  }
  const { cols, rows } = map.land
  const rank = new Map<number, number>()
  for (const t of map.towns) {
    if (!t.ruin) {
      rank.set(t.cell, 1 + CLASS_STEP * (sizeClass(t.size) + (t.capital ? 1 : 0)))
    }
  }
  const worth = map.routes.map((route) => ({ route, worth: ((rank.get(route.a) ?? 1) * (rank.get(route.b) ?? 1)) / Math.max(0.02, arcOf(route.a, route.b, cols, rows)) }))
  worth.sort((p, q) => q.worth - p.worth || p.route.a - q.route.a || p.route.b - q.route.b)
  const root = new Map<number, number>()
  const find = (c: number): number => {
    let r = c
    while (root.has(r)) {
      r = root.get(r) as number
    }
    return r
  }
  const out: WorldRoute[] = []
  const rest: WorldRoute[] = []
  for (const { route } of worth) {
    const a = find(route.a)
    const b = find(route.b)
    if (a === b) {
      rest.push(route)
    } else {
      root.set(a, b)
      out.push(route)
    }
  }
  out.push(...rest.slice(0, Math.round(out.length * EXTRA_ROADS)))
  kept.set(map, out)
  return out
}
