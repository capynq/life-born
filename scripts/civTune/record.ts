import { galaxyRecordState } from '../../src/features/galaxyRecords'
import { recordOf } from '../../src/features/planetSystems'
import { isLost, planetsOf } from '../../src/features/planetSystems/record'
import { Kind } from '../../src/sim/bodies'
import { wrapDelta } from '../../src/sim/period'
import { bodyStateHash } from '../../src/sim/stateHash'
import { MINDS_RUNG } from '../../src/systems/life'
import { GAME_MASS_PER_SUN } from '../../src/systems/star'
import type { PlanetSpec } from '../../src/systems/types'
import { systemOfStar } from '../../src/systems/seed'
import { ringSpecFor } from '../../src/surface/rings'
import type { Region } from '../../src/engine/region'
import { SimHost } from '../../src/worker/simHost'
import type { CivRecording, LightRow, Snap } from './types'

/* The open planets of a host: not lost, not hidden, not never formed. */
function presentPlanets(region: Region, record: NonNullable<ReturnType<typeof recordOf>>): PlanetSpec[] {
  const never = record.never ?? 0
  return planetsOf(region, record).filter((p) => !isLost(record, p) && ((never >>> p.index) & 1) === 0)
}

function richFacts(region: Region, record: NonNullable<ReturnType<typeof recordOf>>, planets: PlanetSpec[], gameMass: number): Pick<LightRow, 'belts' | 'giants' | 'icy' | 'z' | 'mass'> {
  const spec = systemOfStar(region.seed, record.sysId)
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
  return { belts: spec.belts.length, giants, icy, z: record.bornZ ?? 1, mass: gameMass / GAME_MASS_PER_SUN }
}

/* Records one headless universe for the civ replay: every open light (a live star whose record keeps a planet) from `start` to `end` epoch s, sampled every `every` s, with its first and last sight and its place at the reference marks; galaxy records (centre, open lights, stars, big) per sample and their mergers; minds arrivals and falls from the life events. */
export function recordCivs(seed: number, start: number, end: number, every: number, refs: number[], threads: number, log: (line: string) => void): CivRecording {
  const host = new SimHost({ seed, threads })
  host.handle({ type: 'command', command: { type: 'bang' } })
  const { region } = host
  const out: CivRecording = { seed, offset: 0, start, end, every, refs, lights: [], snaps: [], merges: [], minds: [], falls: [], hash: '' }
  region.events.on('lifeRose', (e) => {
    if (e.from < MINDS_RUNG && e.to >= MINDS_RUNG) {
      out.minds.push({ sys: e.sysId, slot: e.index, t: region.epochTime(), mode: e.mode })
    }
  })
  region.events.on('lifeFell', (e) => {
    if (e.from >= MINDS_RUNG) {
      out.falls.push({ sys: e.sysId, slot: e.index, t: region.epochTime(), from: e.from, to: e.to, cause: e.cause })
    }
  })
  const rows = new Map<number, LightRow>()
  const knownSucc = new Set<string>()
  let next = start
  let refAt = 0
  const t0 = Date.now()
  out.offset = region.time - region.epochTime()
  while (region.epochTime() + 1e-9 < end) {
    region.step()
    const now = region.epochTime()
    if (now + 1e-9 < next) {
      continue
    }
    next += every
    const isRef = refAt < refs.length && now + 1e-9 >= refs[refAt]
    const state = galaxyRecordState(region)
    for (const [from, to] of Object.entries(state.successor)) {
      const k = `${from}>${to}`
      if (!knownSucc.has(k)) {
        knownSucc.add(k)
        out.merges.push({ t: now, from: Number(from), to })
      }
    }
    const owner = new Map<number, number>()
    for (const rec of state.records) {
      for (const id of rec.members) {
        owner.set(id, rec.key)
      }
    }
    const period = region.period()
    const size = period?.size ?? 0
    const snap: Snap = { t: now, size, lowX: period?.lowX ?? 0, lowY: period?.lowY ?? 0, galaxies: {} }
    const sums = new Map<number, { ax: number; ay: number; sx: number; sy: number; n: number; open: number }>()
    const { bodies } = region
    for (let i = 0; i < bodies.count; i++) {
      const kind = bodies.kind[i]
      if (kind !== Kind.Star && kind !== Kind.WhiteDwarf) {
        continue
      }
      const id = bodies.id[i]
      const record = recordOf(region, id)
      const key = owner.get(id) ?? -1
      if (kind === Kind.Star && key >= 0) {
        let s = sums.get(key)
        if (s === undefined) {
          s = { ax: bodies.x[i], ay: bodies.y[i], sx: 0, sy: 0, n: 0, open: 0 }
          sums.set(key, s)
        }
        s.sx += size > 0 ? wrapDelta(bodies.x[i] - s.ax, size) : bodies.x[i] - s.ax
        s.sy += size > 0 ? wrapDelta(bodies.y[i] - s.ay, size) : bodies.y[i] - s.ay
        s.n++
      }
      if (record === undefined) {
        continue
      }
      const row = rows.get(record.sysId)
      if (kind === Kind.WhiteDwarf) {
        if (row !== undefined && row.dwarf < 0) {
          row.dwarf = now
        }
        continue
      }
      const planets = presentPlanets(region, record)
      if (planets.length === 0) {
        continue
      }
      if (key >= 0) {
        sums.get(key)!.open++
      }
      const x = bodies.x[i]
      const y = bodies.y[i]
      if (row === undefined) {
        rows.set(record.sysId, { sys: record.sysId, bodyFirst: id, bodyLast: id, first: now, last: now, dwarf: -1, keyFirst: key, keyLast: key, xFirst: x, yFirst: y, xLast: x, yLast: y, at: {}, ...richFacts(region, record, planets, bodies.mass[i]) })
      } else {
        row.bodyLast = id
        row.last = now
        row.keyLast = key
        row.xLast = x
        row.yLast = y
      }
      if (isRef) {
        rows.get(record.sysId)!.at[String(refs[refAt])] = [x, y, key]
      }
    }
    const big = new Set(state.records.filter((r) => r.bigAt >= 0).map((r) => r.key))
    for (const rec of state.records) {
      const s = sums.get(rec.key)
      if (s === undefined || s.n === 0) {
        continue
      }
      snap.galaxies[String(rec.key)] = [s.ax + s.sx / s.n, s.ay + s.sy / s.n, s.open, rec.stars, big.has(rec.key) ? 1 : 0]
    }
    out.snaps.push(snap)
    if (isRef) {
      log(`seed ${seed} ref ${refs[refAt]} step ${region.steps} lights ${rows.size} open now ${[...sums.values()].reduce((a, s) => a + s.open, 0)} minds ${out.minds.length} wall ${((Date.now() - t0) / 1000).toFixed(0)}s`)
      refAt++
    }
  }
  out.lights = [...rows.values()].sort((a, b) => a.sys - b.sys)
  out.end = region.epochTime()
  out.hash = bodyStateHash(region.bodies)
  const solver = region.solver as { dispose?: () => void }
  solver.dispose?.()
  log(`seed ${seed} recorded to ${out.end.toFixed(0)} s: lights ${out.lights.length}, minds ${out.minds.length}, falls ${out.falls.length}, merges ${out.merges.length}, hash ${out.hash} at step ${region.steps}, wall ${((Date.now() - t0) / 1000).toFixed(0)}s`)
  return out
}
