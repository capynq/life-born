import { hash32 } from '../sim/rng'
import { ERA, NONE } from '../systems/world/config'
import { cellDirInto, type Dir3 } from './worldGlobe'
import { atWar, countryOf, type WorldMap, type WorldTown } from './worldMap'
import { mainRoads } from './worldRoads'
import { AIR_BUSY_SIZE, AIR_ERA, AIR_MAX_ARC, AIR_MIN_ARC, AIR_PAIRS, AIR_TOWNS, CLOSED_BORDER, ERA_MAX, ERA_WEIGHT, JITTER, LADDER, LADDER_AT, OPEN_BORDER, ORBIT_MARKS, ORBIT_RING_MARKS, PEOPLE_SCALE } from './worldTraffic.constants'

/* Who moves on a home world's globe (LB-133 step 4), read once per map from what the page holds of the watched world. Real: the links are the routes the Cities view draws (the main ones of the roads between the towns of bordering regions and the sea lanes between ports: worldRoads, of the same graph the sim's plague walks), and a link's volume comes from its two towns' people, its two countries (none between two at war, thin across a closed border), the devastation and famine of its two regions and the people's running pattern (a golden age or a boom fills the roads, a dark age empties them). A ruined or starving town sends nothing, and nothing moves on a world whose people ended. Convention: the marks themselves (a flow, never a trip with a record), the air arcs between the biggest towns of the space age and the stream to orbit from the capital of a spacefaring people. */
export interface TrafficLink {
  a: number
  b: number
  /* The two ends' unit vectors (the globe's own frame) and the great-circle angle between them. */
  da: Dir3
  db: Dir3
  arc: number
  /* Marks on the ladder (0, 1, 2, 4, 8) and whether it is a sea lane; `seed` places its marks. */
  marks: number
  lane: boolean
  seed: number
}

export interface TrafficPlan {
  era: number
  links: TrafficLink[]
  air: TrafficLink[]
  /* The capital the stream to orbit rises from, with its marks; null for none. */
  orbit: { cell: number; dir: Dir3; marks: number; seed: number } | null
  /* Total marks the plan holds before any screen cap. */
  total: number
}

/* What the page knows of the people beyond the map: whether the world's people ended, the pattern's multiplier (systemTraffic's patternBusy), its stage, its ring and whether this world is still its seat. */
export interface TrafficPeople {
  ended: boolean
  busy: number
  spacefaring: boolean
  ring: number
  seated: boolean
}

export const NO_TRAFFIC: TrafficPlan = { era: 0, links: [], air: [], orbit: null, total: 0 }
const UNIT = 1 / 4294967296

function ladderOf(weight: number): number {
  let k = 0
  while (k < LADDER_AT.length && weight >= LADDER_AT[k]) {
    k++
  }
  return LADDER[k]
}

function dirOf(map: WorldMap, cell: number): Dir3 {
  return cellDirInto(map.land.cols, map.land.rows, cell, { x: 0, y: 0, z: 0 })
}

function arcOf(a: Dir3, b: Dir3): number {
  return Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z)))
}

/* The share of a link's traffic its two towns' countries let through. */
function borderShare(map: WorldMap, a: WorldTown, b: WorldTown): number {
  const ca = map.owner[a.region]
  const cb = map.owner[b.region]
  if (ca === cb || ca === NONE || cb === NONE) {
    return 1
  }
  if (atWar(map, ca, cb)) {
    return 0
  }
  const open = Math.min(countryOf(map, ca)?.open ?? 1, countryOf(map, cb)?.open ?? 1)
  return open >= 0.5 ? OPEN_BORDER : CLOSED_BORDER
}

/* The living towns that send traffic: not a ruin, not starving. */
function sendersOf(map: WorldMap): Map<number, WorldTown> {
  const out = new Map<number, WorldTown>()
  for (const t of map.towns) {
    if (!t.ruin && map.starving[t.region] === 0 && !out.has(t.region)) {
      out.set(t.region, t)
    }
  }
  return out
}

export function planWorldTraffic(map: WorldMap, people: TrafficPeople): TrafficPlan {
  const era = Math.max(0, Math.min(ERA_MAX.length - 1, map.era))
  if (people.ended || people.busy <= 0 || era < ERA.villages) {
    return { ...NO_TRAFFIC, era }
  }
  const towns = sendersOf(map)
  const cellRegion = map.land.cellRegion
  const links: TrafficLink[] = []
  let total = 0
  for (const route of mainRoads(map)) {
    const ra = cellRegion[route.a]
    const rb = cellRegion[route.b]
    const ta = towns.get(ra)
    const tb = towns.get(rb)
    if (ta === undefined || tb === undefined) {
      continue
    }
    const share = borderShare(map, ta, tb)
    const harm = 1 - Math.min(1, Math.max(map.devast[ra], map.devast[rb]))
    const seed = hash32(map.civ * 65536 + Math.min(ra, rb) * 256 + Math.max(ra, rb), 0x7aff1c)
    const jitter = 1 + JITTER * (2 * seed * UNIT - 1)
    const weight = ERA_WEIGHT[era] * Math.log2(1 + PEOPLE_SCALE * Math.sqrt(Math.max(0, ta.size) * Math.max(0, tb.size))) * share * harm * people.busy * jitter
    const marks = Math.min(ERA_MAX[era], ladderOf(weight))
    if (marks === 0) {
      continue
    }
    const da = dirOf(map, route.a)
    const db = dirOf(map, route.b)
    links.push({ a: route.a, b: route.b, da, db, arc: Math.max(1e-3, arcOf(da, db)), marks, lane: route.lane, seed })
    total += marks
  }
  const air = era >= AIR_ERA ? airOf(map, towns, people.busy) : []
  for (const l of air) {
    total += l.marks
  }
  const orbit = orbitOf(map, towns, people)
  total += orbit?.marks ?? 0
  return { era, links, air, orbit, total }
}

/* The space age's air routes: pairs of the biggest living towns far enough apart, not across a war, the biggest pairs first. */
function airOf(map: WorldMap, towns: Map<number, WorldTown>, busy: number): TrafficLink[] {
  const big = [...towns.values()].sort((a, b) => b.size - a.size || a.id - b.id).slice(0, AIR_TOWNS)
  const pairs: { a: WorldTown; b: WorldTown; da: Dir3; db: Dir3; arc: number }[] = []
  for (let i = 0; i < big.length; i++) {
    for (let j = i + 1; j < big.length; j++) {
      const a = big[i]
      const b = big[j]
      if (borderShare(map, a, b) === 0) {
        continue
      }
      const da = dirOf(map, a.cell)
      const db = dirOf(map, b.cell)
      const arc = arcOf(da, db)
      if (arc >= AIR_MIN_ARC && arc <= AIR_MAX_ARC) {
        pairs.push({ a, b, da, db, arc })
      }
    }
  }
  pairs.sort((p, q) => q.a.size * q.b.size - p.a.size * p.b.size || p.a.id - q.a.id || p.b.id - q.b.id)
  return pairs.slice(0, AIR_PAIRS).map((p) => ({
    a: p.a.cell,
    b: p.b.cell,
    da: p.da,
    db: p.db,
    arc: p.arc,
    marks: busy >= 1 && p.a.size >= AIR_BUSY_SIZE && p.b.size >= AIR_BUSY_SIZE ? 2 : 1,
    lane: false,
    seed: hash32(map.civ * 65536 + p.a.id * 256 + p.b.id, 0xa1a),
  }))
}

/* The stream to orbit: from the largest living capital of a spacefaring people still seated on this world (or one with a home ring), more with the ring. */
function orbitOf(map: WorldMap, towns: Map<number, WorldTown>, people: TrafficPeople): TrafficPlan['orbit'] {
  if (!people.seated || !(people.spacefaring || people.ring > 0)) {
    return null
  }
  let best: WorldTown | null = null
  for (const t of towns.values()) {
    if (t.capital && (best === null || t.size > best.size)) {
      best = t
    }
  }
  if (best === null) {
    return null
  }
  return { cell: best.cell, dir: dirOf(map, best.cell), marks: people.ring > 0 ? ORBIT_RING_MARKS : ORBIT_MARKS, seed: hash32(map.civ, 0x0b17) }
}
