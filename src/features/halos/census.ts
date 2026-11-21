import { COSMOS, HALOS, SMBH } from '../../config'
import type { Region } from '../../engine/region'
import type { System } from '../../engine/systems'
import { galaxyA } from '../galaxyA'
import { mergeReach, nearestOffset } from './mergeA'
import { Kind, type Bodies } from '../../sim/bodies'
import { halos, spacingOf } from '../../sim/fof'
import {
  haloStateOf,
  relaxRadius,
  shallowPotential,
  sizeTarget,
  truePotential,
  type Candidate,
  type Capture,
  type HaloRecord,
  type HaloState,
} from './model'

export const HALO_LINKING = 0.2

interface Group {
  ids: number[]
  mass: number
  cx: number
  cy: number
  vx: number
  vy: number
  sigma2: number
  r50: number
}

function anchorIndex(bodies: Bodies, rec: HaloRecord): number {
  return bodies.indexOf(rec.anchorId)
}

function groupStats(bodies: Bodies, ids: number[]): Group | null {
  let mass = 0
  let sx = 0
  let sy = 0
  let px = 0
  let py = 0
  for (const id of ids) {
    const i = bodies.indexOf(id)
    const m = bodies.mass[i]
    mass += m
    sx += m * bodies.x[i]
    sy += m * bodies.y[i]
    px += m * bodies.vx[i]
    py += m * bodies.vy[i]
  }
  if (!(mass > 0)) {
    return null
  }
  const cx = sx / mass
  const cy = sy / mass
  const vx = px / mass
  const vy = py / mass
  let sq = 0
  const distances: number[] = []
  for (const id of ids) {
    const i = bodies.indexOf(id)
    const m = bodies.mass[i]
    const dvx = bodies.vx[i] - vx
    const dvy = bodies.vy[i] - vy
    sq += m * (dvx * dvx + dvy * dvy)
    distances.push(Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy))
  }
  distances.sort((a, b) => a - b)
  return {
    ids,
    mass,
    cx,
    cy,
    vx,
    vy,
    sigma2: sq / mass,
    r50: distances[Math.floor(0.5 * (distances.length - 1))],
  }
}

function insideAnyHalo(bodies: Bodies, records: readonly HaloRecord[], x: number, y: number): boolean {
  for (const rec of records) {
    const a = anchorIndex(bodies, rec)
    if (a >= 0 && Math.hypot(x - bodies.x[a], y - bodies.y[a]) < rec.r_t) {
      return true
    }
  }
  return false
}

function pruneGone(bodies: Bodies, state: HaloState): void {
  for (const rec of state.records) {
    rec.members = rec.members.filter((id) => {
      const i = bodies.indexOf(id)
      return i >= 0 && bodies.kind[i] === Kind.DarkMatter
    })
  }
  state.captures = state.captures.filter((c) => bodies.indexOf(c.id) >= 0)
}

function claimedIds(state: HaloState): Set<number> {
  const claimed = new Set<number>()
  for (const rec of state.records) {
    for (const id of rec.members) {
      claimed.add(id)
    }
  }
  return claimed
}

function promote(region: Region, state: HaloState, group: Group): void {
  const uid = state.nextUid++
  const anchorId = region.addBody({ kind: Kind.Halo, x: group.cx, y: group.cy, vx: group.vx, vy: group.vy, mass: 0 })
  state.records.push({
    uid,
    anchorId,
    M: 0,
    r_t: sizeTarget(group.mass),
    bornAt: region.epochTime(),
    mergedFrom: [],
    grainsAbsorbed: 0,
    stellarMass: 0,
    starCount: 0,
    gasMass: 0,
    centralHoleId: -1,
    members: group.ids.slice(),
    massRef: group.mass,
  })
}

function promotionPass(region: Region, state: HaloState): void {
  const { bodies } = region
  const claimed = claimedIds(state)
  const groups = halos(bodies, Kind.DarkMatter, HALO_LINKING, HALOS.minGrains, state.frozenLength * scaleOf(region))
  const ranked: { group: Group; streak: number }[] = []
  const next: Candidate[] = []
  const used = new Set<number>()
  const previous = state.candidates.map((c) => ({ candidate: c, set: new Set(c.members) }))

  for (const g of groups) {
    const ids = g.members.filter((id) => !claimed.has(id))
    if (ids.length < HALOS.minGrains) {
      continue
    }
    const group = groupStats(bodies, ids)
    if (group === null || insideAnyHalo(bodies, state.records, group.cx, group.cy)) {
      continue
    }
    let best = -1
    let bestShared = 0
    previous.forEach((p, k) => {
      if (used.has(k)) {
        return
      }
      let shared = 0
      for (const id of ids) {
        if (p.set.has(id)) {
          shared++
        }
      }
      if (shared >= HALOS.overlap * ids.length && shared > bestShared) {
        best = k
        bestShared = shared
      }
    })
    if (best >= 0) {
      used.add(best)
    }
    const streak = best >= 0 ? previous[best].candidate.streak + 1 : 1
    const bound = group.r50 > 0 && group.sigma2 < (2 * region.config.G * group.mass) / group.r50
    if (streak >= HALOS.stablePasses && bound) {
      ranked.push({ group, streak })
    } else {
      next.push({ members: ids, streak })
    }
  }

  ranked.sort((p, q) => q.group.mass - p.group.mass || p.group.ids[0] - q.group.ids[0])
  for (const { group } of ranked) {
    if (state.records.length < HALOS.maxHalos) {
      promote(region, state, group)
    } else {
      next.push({ members: group.ids, streak: HALOS.stablePasses })
    }
  }
  state.candidates = next
}

function absorb(region: Region, rec: HaloRecord, id: number): void {
  const { bodies } = region
  const g = bodies.indexOf(id)
  const m = bodies.mass[g]
  const gx = bodies.x[g]
  const gy = bodies.y[g]
  const gvx = bodies.vx[g]
  const gvy = bodies.vy[g]
  const a = anchorIndex(bodies, rec)
  const M0 = rec.M
  const M1 = M0 + m
  let nx = bodies.x[a]
  let ny = bodies.y[a]
  let nvx = gvx
  let nvy = gvy
  if (M0 > 0) {
    nx = (M0 * bodies.x[a] + m * gx) / M1
    ny = (M0 * bodies.y[a] + m * gy) / M1
    nvx = (M0 * bodies.vx[a] + m * gvx) / M1
    nvy = (M0 * bodies.vy[a] + m * gvy) / M1
  }
  region.removeBody(g)
  const a2 = anchorIndex(bodies, rec)
  bodies.x[a2] = nx
  bodies.y[a2] = ny
  bodies.vx[a2] = nvx
  bodies.vy[a2] = nvy
  rec.M = M1
  rec.grainsAbsorbed++
  rec.members = rec.members.filter((k) => k !== id)
}

function drainPass(region: Region, state: HaloState): void {
  const { bodies } = region
  const G = region.config.G
  for (const rec of state.records) {
    const count0 = rec.members.length
    if (count0 === 0) {
      continue
    }
    const a = anchorIndex(bodies, rec)
    const ranked = rec.members.map((id) => {
      const i = bodies.indexOf(id)
      const dx = bodies.x[i] - bodies.x[a]
      const dy = bodies.y[i] - bodies.y[a]
      const dvx = bodies.vx[i] - bodies.vx[a]
      const dvy = bodies.vy[i] - bodies.vy[a]
      const energy = 0.5 * (dvx * dvx + dvy * dvy) + truePotential(rec.massRef, rec.r_t, Math.hypot(dx, dy), G)
      return { id, energy }
    })
    ranked.sort((p, q) => p.energy - q.energy || p.id - q.id)
    const share = region.cosmic === null ? HALOS.drainShare : COSMOS.haloDrain
    const take = Math.min(count0, Math.ceil(share * count0))
    for (let k = 0; k < take; k++) {
      absorb(region, rec, ranked[k].id)
    }
  }
}

function capturePass(region: Region, state: HaloState): void {
  const { bodies } = region
  const G = region.config.G
  const claimed = claimedIds(state)
  const previous = new Map<number, Capture>(state.captures.map((c) => [c.id, c]))
  const next: Capture[] = []
  for (const rec of state.records) {
    if (!(rec.M > 0)) {
      continue
    }
    const a = anchorIndex(bodies, rec)
    const wellDepth = (region.cosmic === null ? 1 : COSMOS.haloCapture) * (-G * rec.M / rec.r_t)
    const reach = (region.cosmic === null ? 1 : COSMOS.haloReach) * rec.r_t
    for (let i = 0; i < bodies.count; i++) {
      if (bodies.kind[i] !== Kind.DarkMatter) {
        continue
      }
      const id = bodies.id[i]
      if (claimed.has(id)) {
        continue
      }
      const dx = bodies.x[i] - bodies.x[a]
      const dy = bodies.y[i] - bodies.y[a]
      const r = Math.hypot(dx, dy)
      if (r >= reach) {
        continue
      }
      const dvx = bodies.vx[i] - bodies.vx[a]
      const dvy = bodies.vy[i] - bodies.vy[a]
      const energy = 0.5 * (dvx * dvx + dvy * dvy) + truePotential(rec.M, rec.r_t, r, G)
      if (!(energy < wellDepth)) {
        continue
      }
      const prior = previous.get(id)
      const passes = prior !== undefined && prior.uid === rec.uid ? prior.passes + 1 : 1
      if (passes >= 2) {
        rec.members.push(id)
        claimed.add(id)
      } else {
        next.push({ id, uid: rec.uid, passes })
      }
    }
  }
  state.captures = next
}

function heavierFirst(p: HaloRecord, q: HaloRecord): [HaloRecord, HaloRecord] {
  return q.M > p.M || (q.M === p.M && q.uid < p.uid) ? [q, p] : [p, q]
}

function mergeTest(region: Region, host: HaloRecord, sat: HaloRecord): boolean {
  const { bodies } = region
  const G = region.config.G
  const ih = anchorIndex(bodies, host)
  const is = anchorIndex(bodies, sat)
  if (!(sat.M > 0) || !(host.M > 0) || ih < 0 || is < 0) {
    return false
  }
  const offset = nearestOffset(region, host, sat)
  const d = Math.hypot(offset.dx, offset.dy)
  const rsHost = host.r_t / HALOS.concentration
  const rsSat = sat.r_t / HALOS.concentration
  const reach = galaxyA(region) ? mergeReach(host, sat) : HALOS.mergeFraction * (rsHost + rsSat)
  if (!(d < reach)) {
    return false
  }
  const dvx = bodies.vx[is] - bodies.vx[ih]
  const dvy = bodies.vy[is] - bodies.vy[ih]
  return dvx * dvx + dvy * dvy < (2 * G * (host.M + sat.M)) / Math.max(d, rsHost)
}

function mergeInto(region: Region, state: HaloState, host: HaloRecord, lost: HaloRecord): void {
  const { bodies } = region
  const ih = anchorIndex(bodies, host)
  const il = anchorIndex(bodies, lost)
  const Mh = host.M
  const Ml = lost.M
  const Mt = Mh + Ml
  if (galaxyA(region)) {
    const offset = nearestOffset(region, host, lost)
    bodies.x[ih] += (Ml * offset.dx) / Mt
    bodies.y[ih] += (Ml * offset.dy) / Mt
  } else {
    bodies.x[ih] = (Mh * bodies.x[ih] + Ml * bodies.x[il]) / Mt
    bodies.y[ih] = (Mh * bodies.y[ih] + Ml * bodies.y[il]) / Mt
  }
  bodies.vx[ih] = (Mh * bodies.vx[ih] + Ml * bodies.vx[il]) / Mt
  bodies.vy[ih] = (Mh * bodies.vy[ih] + Ml * bodies.vy[il]) / Mt
  host.M = Mt
  host.members = host.members.concat(lost.members)
  host.grainsAbsorbed += lost.grainsAbsorbed
  host.massRef += lost.massRef
  host.mergedFrom.push({ uid: lost.uid, time: region.time, mass: Ml })
  region.removeBody(bodies.indexOf(lost.anchorId))
  state.records = state.records.filter((rec) => rec !== lost)
  state.encounters = state.encounters.filter((e) => e.hostUid !== lost.uid && e.satUid !== lost.uid)
  region.events.emit('halosMerged', { keepUid: host.uid, lostUid: lost.uid, massKeep: Mh, massLost: Ml })
}

function mergePass(region: Region, state: HaloState): void {
  let merged = true
  while (merged) {
    merged = false
    for (let p = 0; p < state.records.length && !merged; p++) {
      for (let q = p + 1; q < state.records.length && !merged; q++) {
        const [host, sat] = heavierFirst(state.records[p], state.records[q])
        if (mergeTest(region, host, sat)) {
          mergeInto(region, state, host, sat)
          merged = true
        }
      }
    }
  }
}

function encounterPass(region: Region, state: HaloState): void {
  const { bodies } = region
  const G = region.config.G
  for (let p = 0; p < state.records.length; p++) {
    for (let q = p + 1; q < state.records.length; q++) {
      const [host, sat] = heavierFirst(state.records[p], state.records[q])
      const ih = anchorIndex(bodies, host)
      const is = anchorIndex(bodies, sat)
      if (!(sat.M > 0) || !(host.M > 0) || ih < 0 || is < 0) {
        continue
      }
      const dx = bodies.x[is] - bodies.x[ih]
      const dy = bodies.y[is] - bodies.y[ih]
      const d = Math.hypot(dx, dy)
      if (!(d < host.r_t)) {
        continue
      }
      const dvx = bodies.vx[is] - bodies.vx[ih]
      const dvy = bodies.vy[is] - bodies.vy[ih]
      const energy = 0.5 * (dvx * dvx + dvy * dvy) + shallowPotential(host.M, host.r_t, d, G)
      if (!(energy < 0)) {
        continue
      }
      if (state.encounters.some((e) => e.hostUid === host.uid && e.satUid === sat.uid)) {
        continue
      }
      state.encounters.push({ hostUid: host.uid, satUid: sat.uid })
      region.events.emit('haloEncounter', { aUid: host.uid, bUid: sat.uid, x: bodies.x[is], y: bodies.y[is] })
    }
  }
}

function relaxPass(region: Region, state: HaloState, dt: number): void {
  const { bodies } = region
  const G = region.config.G
  for (const rec of state.records) {
    if (anchorIndex(bodies, rec) < 0) {
      continue
    }
    const target = sizeTarget(Math.max(rec.M, rec.massRef))
    rec.r_t = relaxRadius(rec.r_t, rec.M, G, dt, target)
  }
}

/* In an expanding box the frozen link is kept comoving and stretched by a(t); without one a is 1 and the link stays the physical one frozen at the first census. */
export function scaleOf(region: Region): number {
  return region.cosmic === null ? 1 : region.cosmic.scale(region.epochTime())
}

export function runCensus(region: Region, dt: number): void {
  const state = haloStateOf(region)
  const { bodies } = region
  if (state.frozenLength <= 0) {
    state.frozenLength = (HALO_LINKING * spacingOf(bodies, Kind.DarkMatter)) / scaleOf(region)
  }
  pruneGone(bodies, state)
  promotionPass(region, state)
  capturePass(region, state)
  drainPass(region, state)
  mergePass(region, state)
  encounterPass(region, state)
  relaxPass(region, state, dt)
  region.markAccelDirty()
}

export function runFacts(region: Region): void {
  const state = haloStateOf(region)
  const { bodies } = region
  for (const rec of state.records) {
    const a = anchorIndex(bodies, rec)
    if (a < 0) {
      continue
    }
    const holeRadius = SMBH.centralFraction * rec.r_t
    let stellarMass = 0
    let starCount = 0
    let gasMass = 0
    let holeId = -1
    let holeMass = -1
    for (let i = 0; i < bodies.count; i++) {
      const kind = bodies.kind[i]
      const r = Math.hypot(bodies.x[i] - bodies.x[a], bodies.y[i] - bodies.y[a])
      if (r < rec.r_t) {
        if (kind === Kind.Star || kind === Kind.WhiteDwarf || kind === Kind.NeutronStar) {
          stellarMass += bodies.mass[i]
          starCount++
        } else if (kind === Kind.Dust) {
          gasMass += bodies.mass[i]
        }
      }
      if (kind === Kind.BlackHole && r < holeRadius) {
        const m = bodies.mass[i]
        if (m > holeMass || (m === holeMass && bodies.id[i] < holeId)) {
          holeMass = m
          holeId = bodies.id[i]
        }
      }
    }
    rec.stellarMass = stellarMass
    rec.starCount = starCount
    rec.gasMass = gasMass
    rec.centralHoleId = galaxyA(region) ? rec.centralHoleId : holeId
  }
}

export const censusSystem: System = {
  id: 'halos.census',
  phase: 'pre',
  order: -10,
  rateHz: 1 / HALOS.censusSeconds,
  update(region: Region, dt: number): void {
    runCensus(region, dt)
  },
}

export const factsSystem: System = {
  id: 'halos.facts',
  phase: 'pre',
  order: -9,
  rateHz: 0.5,
  update(region: Region): void {
    runFacts(region)
  },
}
