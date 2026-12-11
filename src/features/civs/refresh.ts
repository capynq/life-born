import type { Region } from '../../engine/region'
import { Kind } from '../../sim/bodies'
import { CIV, STAGE, TP } from '../../systems/civ/config'
import { homeWarning, hostLost } from '../../systems/civ/hooks'
import { richness } from '../../systems/civ/graph'
import type { CivWorld } from '../../systems/civ/types'
import { seatOf } from '../../systems/civ/seat'
import { clearSwarm } from '../../systems/civ/swarm'
import { isLive } from '../../systems/civ/world'
import { specFor } from '../../systems/specMemo'
import { GAME_MASS_PER_SUN } from '../../systems/star'
import type { PlanetSpec } from '../../systems/types'
import { ringSpecFor } from '../../surface/rings'
import { galaxyRecords } from '../galaxyRecords'
import { hostFacts, modeAtAge, modeNow, stateNow } from '../life/facts'
import { isLost } from '../planetSystems/record'
import { SYSTEM_COMPONENT, type SystemRecord } from '../planetSystems/types'
import { foundLateMinds } from './backfill'
import { linkNeighbours } from './graph'
import { seatPass } from './seat'
import { addLight, indexOfSys, listedOf } from './state'
import { WARN_SECONDS, type CivState } from './types'

interface Present {
  mask: number
  cut: number
  hidden: number
  never: number
  planets: PlanetSpec[]
}

const present = new WeakMap<SystemRecord, Present>()

/* The planets a host keeps (C2's recorder): not lost, not hidden, not a slot that never formed. Kept per record and checked against the bits it was read from, since some writers change a record in place. */
export function presentPlanets(region: Region, record: SystemRecord): PlanetSpec[] {
  const hidden = record.hidden ?? 0
  const never = record.never ?? 0
  const known = present.get(record)
  if (known !== undefined && known.mask === record.mask && known.cut === record.cut && known.hidden === hidden && known.never === never) {
    return known.planets
  }
  const planets = specFor(region.seed, record.sysId).planets.filter((p) => ((hidden >>> p.index) & 1) === 0 && !isLost(record, p) && ((never >>> p.index) & 1) === 0)
  present.set(record, { mask: record.mask, cut: record.cut, hidden, never, planets })
  return planets
}

/* A11 richness at first sight: belts, ringed giants and icy moons (moons of worlds beyond the frost line) of the planets kept, the star's birth metals and its mass. */
export function richOf(region: Region, record: SystemRecord, planets: readonly PlanetSpec[], gameMass: number): number {
  let giants = 0
  let icy = 0
  for (const p of planets) {
    if (p.composition === 'gasGiant' || p.composition === 'iceGiant') {
      giants += ringSpecFor(p, p.composition === 'gasGiant' ? 'gas-giant' : 'ice-giant') !== null ? 1 : 0
    }
    if (p.x >= 1) {
      icy += p.moons.length
    }
  }
  const spec = specFor(region.seed, record.sysId)
  return richness({ belts: spec.belts.length, giants, icyMoons: icy, z: record.bornZ ?? 1, mass: gameMass / GAME_MASS_PER_SUN })
}

function memberKeys(region: Region): Map<number, number> {
  const out = new Map<number, number>()
  for (const rec of galaxyRecords(region)) {
    for (const id of rec.members) {
      out.set(id, rec.key)
    }
  }
  return out
}

/* A light closes for good: a white dwarf keeps a settled light at reduced share; anything else loses it and dims its neighbours (A27). */
export function closeLight(state: CivState, w: CivWorld, j: number, dwarf: boolean, year: number): void {
  hostLost(w, j, dwarf, year)
  w.graph.open[j] = 0
  w.graph.galaxy[j] = -2 - j
  state.closed[j] = 1
}

/* The host left the universe: a light still open or still held is lost as a non-dwarf close. */
export function hostGone(state: CivState, w: CivWorld, j: number, year: number): void {
  if (w.graph.open[j] === 1 || w.lights.owner[j] >= 0) {
    closeLight(state, w, j, false, year)
  }
  state.closed[j] = 1
  state.host[j] = -1
  clearSwarm(w.lights, j)
}

/* A22: a seat world (the birth world while unmoved) whose habitable spell ends within 100 Myr on its host's pure light curve warns its civ once it is past the leap. A seatless civ has no world to warn about. */
function warnHomes(region: Region, state: CivState, w: CivWorld, year: number): void {
  const records = region.component<SystemRecord>(SYSTEM_COMPONENT)
  for (const id of w.live) {
    const civ = w.civs[id]
    const seat = seatOf(civ)
    if (seat.light < 0 || seat.slot < 0 || civ.tpCount < 2 || civ.tpState[TP.crisis] !== 0 || (civ.stage !== STAGE.starfaring && civ.stage !== STAGE.inward)) {
      continue
    }
    const hostId = state.host[seat.light]
    const index = hostId < 0 ? -1 : region.bodies.indexOf(hostId)
    const record = index < 0 ? undefined : records.get(hostId)
    const facts = record === undefined ? undefined : hostFacts(region, index, record)
    const planet = facts?.spec.planets.find((p) => p.index === seat.slot)
    if (facts === undefined || planet === undefined || modeNow(stateNow(facts, planet)) === 0) {
      continue
    }
    if (modeAtAge(facts, planet, facts.age + WARN_SECONDS) === 0 && isLive(civ)) {
      homeWarning(w, civ.id, year)
    }
  }
}

/* Re-reads the lights from the bodies (design 2.5): every graph light's host, place and galaxy key; lights that closed (the host became a white dwarf, kept no planet, or left), lights that opened, and new lights in sysId order; then the neighbour lists, the returns and re-seats of civs that lost a world (seat.ts) and the home warnings. The model hears each change as the replay's open and close. Whether a star keeps a planet is read once per body (`keeps`). */
export function refreshLights(region: Region, state: CivState, w: CivWorld, year: number): void {
  const { bodies } = region
  const records = region.component<SystemRecord>(SYSTEM_COMPONENT)
  const keys = memberKeys(region)
  const seen = new Map<number, number>()
  const fresh: { sysId: number; index: number }[] = []
  const keeps = new Uint8Array(bodies.count)
  for (let i = 0; i < bodies.count; i++) {
    const kind = bodies.kind[i]
    if (kind !== Kind.Star && kind !== Kind.WhiteDwarf) {
      continue
    }
    const record = records.get(bodies.id[i])
    if (record === undefined) {
      continue
    }
    seen.set(record.sysId, i)
    if (kind === Kind.Star && presentPlanets(region, record).length > 0) {
      keeps[i] = 1
      if (indexOfSys(region, state, record.sysId) < 0) {
        fresh.push({ sysId: record.sysId, index: i })
      }
    }
  }
  const g = w.graph
  for (let j = 0; j < g.n; j++) {
    if (state.host[j] < 0) {
      continue
    }
    const i = seen.get(g.sys[j])
    if (i === undefined) {
      hostGone(state, w, j, year)
      continue
    }
    state.host[j] = bodies.id[i]
    g.x[j] = bodies.x[i]
    g.y[j] = bodies.y[i]
    const kind = bodies.kind[i]
    const open = keeps[i] === 1
    if (g.open[j] === 1 && !open) {
      closeLight(state, w, j, kind === Kind.WhiteDwarf, year)
    } else if (g.open[j] === 0 && open && state.closed[j] === 0) {
      g.open[j] = 1
    }
    if (g.open[j] === 1) {
      g.galaxy[j] = keys.get(bodies.id[i]) ?? -2 - j
    }
  }
  fresh.sort((a, b) => a.sysId - b.sysId)
  for (const { sysId, index } of fresh) {
    const record = records.get(bodies.id[index]) as SystemRecord
    const j = addLight(region, state, w, sysId, bodies.id[index], bodies.x[index], bodies.y[index], richOf(region, record, presentPlanets(region, record), bodies.mass[index]))
    g.open[j] = 1
    g.galaxy[j] = keys.get(bodies.id[index]) ?? -2 - j
  }
  g.period = region.period()?.size ?? 0
  foundLateMinds(region, state, w, seen, year)
  state.linked = listedOf(state, g.n)
  linkNeighbours(g, state.linked, CIV.reach)
  seatPass(region, state, w, year)
  warnHomes(region, state, w, year)
}
