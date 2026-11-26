import { pairFrameOf } from '../../src/features/binaries'
import { galaxyRecordState } from '../../src/features/galaxyRecords'
import { formingBits, planetLedger, recordOf } from '../../src/features/planetSystems'
import { Flag, Kind } from '../../src/sim/bodies'
import { ageHost, habitabilityLight, modeOfState, slotStateOf, type HostTime } from '../../src/systems/habitability'
import { isLocked } from '../../src/systems/life'
import { pairDisplayOf } from '../../src/systems/pairDisplay'
import { specFor } from '../../src/systems/specMemo'
import type { Region } from '../../src/engine/region'
import { SimHost } from '../../src/worker/simHost'
import type { GalaxyMark, Hit, Recorded, Spell } from './types'

const MARKS = [1800, 2700, 3600, 4500, 5400]

/* Optional taps for a driver that wants more than the spells: `start` once after the bang, `sample` after each sampled step (with the galaxy owner of each member id). */
export interface RecordProbe {
  start?(host: SimHost): void
  sample?(region: Region, owner: ReadonlyMap<number, number>): void
}

interface Open {
  spell: Spell
  hostId: number
}

/* Runs one headless universe and keeps what the life replay needs: every ever-habitable slot's spells (sampled every `every` game-s with the patched slotMode predicate over the record's impact traits, so bare, dry and water-delivery flips are in), the sim's own planetImpact events, and the galaxy records at marks. */
export function recordUniverse(seed: number, duration: number, every: number, threads: number, log: (line: string) => void, probe: RecordProbe = {}): Recorded {
  const host = new SimHost({ seed, threads })
  host.handle({ type: 'command', command: { type: 'bang' } })
  const { region } = host
  probe.start?.(host)
  const spells: Spell[] = []
  const hits: Hit[] = []
  const born: Record<string, number> = {}
  const marks: Record<string, GalaxyMark> = {}
  const showerBins: Record<string, number[]> = {}
  const out: Recorded = { seed, offset: 0, duration: 0, every, spells, hits, born, marks, ledgerImpacts: 0, ledgerShowers: 0, showerBins }
  region.events.on('planetImpact', (event) => {
    hits.push({ sysId: event.sysId, slot: event.index, bin: event.bin, tier: event.tier, lifeTier: event.lifeTier, shower: event.shower })
    if (event.shower) {
      ;(showerBins[event.sysId] ??= []).push(event.bin)
    }
  })
  const open = new Map<string, Open>()
  const owner = new Map<number, number>()
  let next = every
  let markAt = 0
  const t0 = Date.now()
  let sampledOffset = Number.NaN
  while (region.epochTime() < duration) {
    region.step()
    if (region.epochTime() + 1e-9 < next) {
      continue
    }
    next += every
    const now = region.time
    const offset = region.time - region.epochTime()
    if (Number.isNaN(sampledOffset)) {
      sampledOffset = offset
    } else if (Math.abs(offset - sampledOffset) > 1e-6) {
      throw new Error(`region.time minus epochTime moved: ${sampledOffset} to ${offset}`)
    }
    const needState = markAt < MARKS.length && region.epochTime() >= MARKS[markAt]
    const state = galaxyRecordState(region)
    owner.clear()
    for (const rec of state.records) {
      for (const id of rec.members) {
        owner.set(id, rec.key)
      }
    }
    probe.sample?.(region, owner)
    const { bodies } = region
    const seen = new Set<string>()
    for (let i = 0; i < bodies.count; i++) {
      const kind = bodies.kind[i]
      if (kind !== Kind.Star && kind !== Kind.WhiteDwarf) {
        continue
      }
      const id = bodies.id[i]
      const record = recordOf(region, id)
      if (record === undefined) {
        continue
      }
      const pf = pairFrameOf(region, id)
      const pair = pf === undefined ? null : pairDisplayOf(seed, id, pf.stage, pf.mA, pf.mB, pf.sep)
      const time: HostTime = { ageSeconds: bodies.age[i], kind, giant: (bodies.flags[i] & Flag.Giant) !== 0 }
      const aged = ageHost(bodies.mass[i], pair, time)
      const light = habitabilityLight(aged.mass, aged.pair)
      const forming = formingBits(region, record)
      const key = owner.get(id) ?? -1
      const spec = specFor(seed, record.sysId)
      if (record.bornAt !== undefined) {
        born[record.sysId] = record.bornAt
      }
      for (const planet of spec.planets) {
        const world = `${record.sysId}:${planet.index}`
        const state = slotStateOf(planet, light, record.mask, record.cut, forming, pair, record.traits ?? 0, 0)
        const mode = state === null ? 0 : modeOfState(state)
        const cur = open.get(world)
        if (cur !== undefined) {
          seen.add(world)
          cur.spell.key = key
          if (cur.spell.mode === mode) {
            cur.hostId = id
            continue
          }
          cur.spell.end = now
          spells.push(cur.spell)
          open.delete(world)
        }
        if (mode !== 0 && state !== null) {
          seen.add(world)
          open.set(world, { hostId: id, spell: { sysId: record.sysId, slot: planet.index, mode, start: now, end: -1, key, locked: isLocked(state) } })
        }
      }
    }
    for (const [world, cur] of open) {
      if (!seen.has(world)) {
        cur.spell.end = now
        spells.push(cur.spell)
        open.delete(world)
      }
    }
    if (needState) {
      marks[MARKS[markAt]] = { records: state.records.map((r) => ({ key: r.key, stars: r.stars, bigAt: r.bigAt })), successor: { ...state.successor } }
      log(`seed ${seed} mark ${MARKS[markAt]} steps ${region.steps} open ${open.size} spells ${spells.length} hits ${hits.length} wall ${((Date.now() - t0) / 1000).toFixed(0)}s`)
      markAt++
    }
  }
  for (const cur of open.values()) {
    spells.push(cur.spell)
  }
  const ledger = planetLedger(region)
  out.ledgerImpacts = ledger?.impacts ?? -1
  out.ledgerShowers = ledger?.showers ?? -1
  out.offset = sampledOffset
  out.duration = region.epochTime()
  const solver = region.solver as { dispose?: () => void }
  solver.dispose?.()
  log(`seed ${seed} recorded: spells ${spells.length} hits ${hits.length} wall ${((Date.now() - t0) / 1000).toFixed(0)}s`)
  return out
}
