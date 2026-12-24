import { describe, expect, test } from 'bun:test'
import { serialize } from 'node:v8'
import { HAND } from '../src/config'
import { civDigestOf, civStateOf } from '../src/features/civs'
import { HAND_HEADER, HAND_MISS, HAND_ROW, HAND_ROW_COLUMNS, handDigestOf, handFrame, handPreview, handStateOf, type HandPreview, type HandTarget } from '../src/features/hand'
import { lifeDigestOf } from '../src/features/life'
import { SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { catchingUp } from '../src/features/hand/verdict'
import { shieldsOf, settleShields } from '../src/features/planetSystems/shields'
import { Kind } from '../src/sim/bodies'
import { bodyStateHash } from '../src/sim/stateHash'
import { foldBins, hazardRow, TRAIT_SLOTS } from '../src/systems/bombardment'
import { END, STAGE } from '../src/systems/civ/config'
import { LOSS } from '../src/systems/civ/seat'
import { BARREN_MASS } from '../src/systems/constants'
import { HAND_REFUSAL, scheduledHits, type HandPower } from '../src/systems/hand'
import { specFor } from '../src/systems/specMemo'
import type { PlanetSpec } from '../src/systems/types'
import { SimHost } from '../src/worker/simHost'
import { FIXTURE_MINDS, foundOnLivingSurface, loadRecord, openSave, settle, worldOf } from './helpers/civSim'

/* LB-8's hand in the sim (P2b, powers design 2 and 3), on the minds fixture (seed 2 at 2,200 game-s): each power on a planet applies as its preview said, a stale key is a miss that charges nothing, a comet on a rising civ's world ends it at the command's year, a pending power survives a resume, a preview writes nothing, and a universe where no power is used equals one without the feature. */

const TIMEOUT = 300_000

interface Found {
  target: HandTarget
  preview: HandPreview
}

function records(host: SimHost): Map<number, SystemRecord> {
  return new Map(host.region.component<SystemRecord>(SYSTEM_COMPONENT).entries())
}

/* The first planet slot (below the trait word) of a star whose preview of `power` passes `pick`. */
function findTarget(host: SimHost, power: HandPower, arg: number, pick: (p: HandPreview) => boolean): Found {
  const { region } = host
  const { bodies } = region
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.Star) {
      continue
    }
    const record = records(host).get(bodies.id[i])
    if (record === undefined) {
      continue
    }
    for (const planet of specFor(region.seed, record.sysId).planets) {
      if (planet.index >= TRAIT_SLOTS) {
        continue
      }
      const target = { hostId: bodies.id[i], sysId: record.sysId, slot: planet.index, moon: -1 }
      const preview = handPreview(region, 1, power, target, arg, 2)
      if (preview.refusal === 0 && pick(preview)) {
        return { target, preview }
      }
    }
  }
  throw new Error(`no ${power} target`)
}

/* Two worlds of one star, readied by hand: slot `air` wet with its air gone, slot `water` dry, both large enough for a comet's delivery. */
function airAndWater(host: SimHost): { air: Found; water: HandTarget } {
  const { region } = host
  for (const [hostId, record] of records(host)) {
    const i = region.bodies.indexOf(hostId)
    if (i < 0 || region.bodies.kind[i] !== Kind.Star || catchingUp(region, record)) {
      continue
    }
    const at = (slot: number): HandTarget => ({ hostId, sysId: record.sysId, slot, moon: -1 })
    const present = (p: PlanetSpec): boolean => {
      const refusal = handPreview(region, 1, 'comet', at(p.index), 0, 2).refusal
      return refusal !== HAND_REFUSAL.gone && refusal !== HAND_REFUSAL.notYet
    }
    const worlds = specFor(region.seed, record.sysId).planets.filter((p) => p.index < TRAIT_SLOTS && p.massEarth >= BARREN_MASS && record.life?.find((e) => e.slot === p.index)?.mode !== 1 && present(p))
    if (worlds.length < 2) {
      continue
    }
    const [a, b] = worlds
    const kept = record.traits ?? 0
    let traits = kept & ~(1 << a.index) & ~(1 << b.index) & ~(1 << (TRAIT_SLOTS + b.index))
    traits |= (a.wet ? 0 : 1 << a.index) | (b.wet ? 1 << b.index : 0) | (1 << (TRAIT_SLOTS + a.index))
    record.traits = traits
    const preview = handPreview(region, 1, 'comet', at(a.index), 0, 2)
    if (preview.refusal === 0 && preview.comet?.kind === 'air' && handPreview(region, 1, 'comet', at(b.index), 0, 2).comet?.kind === 'water') {
      return { air: { target: at(a.index), preview }, water: at(b.index) }
    }
    record.traits = kept
  }
  throw new Error('no star with two worlds for air and water')
}

function send(host: SimHost, seq: number, power: HandPower, found: Found, arg: number, expect = found.preview.key): void {
  host.handle({ type: 'command', command: { type: 'hand', seq, power, ...found.target, arg, expect: [...expect] } })
  host.region.step()
}

function opened(): SimHost {
  const host = openSave(FIXTURE_MINDS)
  host.region.step()
  return host
}

const recordAt = (host: SimHost, target: HandTarget): SystemRecord => records(host).get(target.hostId) as SystemRecord

function outcome(host: SimHost): string {
  settle(host)
  const { region } = host
  return [region.steps, bodyStateHash(region.bodies), civDigestOf(region), lifeDigestOf(region), handDigestOf(region)].join('|')
}

describe('each power on a planet applies as previewed', () => {
  test('a comet brings water to a dry world, and its card bit is kept', () => {
    const host = opened()
    const found = findTarget(host, 'comet', 0, (p) => p.comet?.kind === 'water')
    send(host, 7, 'comet', found, 0)
    const record = recordAt(host, found.target)
    expect(handStateOf(host.region)).toEqual({ spent: HAND.cost.delivery, last: [7, 1, 0] })
    expect(((record.traits ?? 0) >>> found.target.slot) & 1).toBe(1)
    expect(((record.hand?.comet ?? 0) >>> found.target.slot) & 1).toBe(1)
  }, TIMEOUT)

  test('a comet on surface life resets it to the previewed depth and marks the last large hit as yours', () => {
    const host = opened()
    const found = findTarget(host, 'comet', 0, (p) => p.comet?.kind === 'reset' && p.civ === null)
    send(host, 3, 'comet', found, 0)
    const record = recordAt(host, found.target)
    const entry = record.life?.find((e) => e.slot === found.target.slot)
    expect(entry?.rung).toBe(found.preview.comet?.fallTo)
    expect(record.hand?.struck).toBe(record.hit)
    expect((record.hit ?? 0) % 16).toBe(found.target.slot)
    expect(handStateOf(host.region).last).toEqual([3, 1, 0])
  }, TIMEOUT)

  test('a shield is raised over the previewed window; a climate step is kept in its nibble', () => {
    const host = opened()
    const shield = findTarget(host, 'shield', 0, () => true)
    send(host, 1, 'shield', shield, shield.preview.shield?.fromBin ?? 0)
    expect(recordAt(host, shield.target).hand?.shields).toEqual([[shield.target.slot, shield.preview.shield?.fromBin ?? -1, shield.preview.shield?.untilBin ?? -1, 0, 0]])
    const climate = findTarget(host, 'climate', -1, () => true)
    send(host, 2, 'climate', climate, -1)
    const word = recordAt(host, climate.target).hand?.climate ?? 0
    expect(((word >>> (4 * climate.target.slot)) & 0xf) - 16).toBe(-1)
    expect(handStateOf(host.region)).toEqual({ spent: HAND.cost.shield + HAND.cost.climate, last: [2, 1, 0] })
    const frame = handFrame(host.region)
    expect(Array.from(frame.subarray(0, HAND_HEADER))).toEqual([HAND.cost.shield + HAND.cost.climate, 2, 1, 0])
    const kinds = []
    for (let o = HAND_HEADER; o < frame.length; o += HAND_ROW_COLUMNS) {
      kinds.push(frame[o + 1])
    }
    expect(kinds.filter((k) => k === HAND_ROW.shield).length).toBe(1)
  }, TIMEOUT)

  test('air from your comet keeps its own bit, in the record, the frame and the digest, through a later comet on another slot', () => {
    const host = opened()
    const { region } = host
    const pair = airAndWater(host)
    const record = recordAt(host, pair.air.target)
    const digest = handDigestOf(region)
    send(host, 1, 'comet', pair.air, 0)
    const airBit = 1 << (2 * TRAIT_SLOTS + pair.air.target.slot)
    expect((record.hand?.comet ?? 0) & airBit).toBe(airBit)
    expect(((record.traits ?? 0) >>> (TRAIT_SLOTS + pair.air.target.slot)) & 1).toBe(0)
    expect(handDigestOf(region)).not.toBe(digest)
    const water = { target: pair.water, preview: handPreview(region, 2, 'comet', pair.water, 0, 2) }
    expect(water.preview.comet?.kind).toBe('water')
    send(host, 2, 'comet', water, 0)
    const word = record.hand?.comet ?? 0
    expect({ air: word & airBit, oceans: (word >>> pair.water.slot) & 1, last: handStateOf(region).last }).toEqual({ air: airBit, oceans: 1, last: [2, 1, 0] })
    const frame = handFrame(region)
    let comet = -1
    for (let o = HAND_HEADER; o < frame.length; o += HAND_ROW_COLUMNS) {
      if (frame[o] === pair.air.target.hostId && frame[o + 1] === HAND_ROW.record) {
        comet = frame[o + 5]
      }
    }
    expect(comet).toBe(word)
  }, TIMEOUT)

  test('a stale key is a miss: nothing changes and nothing is charged', () => {
    const host = opened()
    const found = findTarget(host, 'comet', 0, (p) => p.comet?.kind === 'water')
    const traits = recordAt(host, found.target).traits
    send(host, 9, 'comet', found, 0, [...found.preview.key, 1])
    expect(handStateOf(host.region)).toEqual({ spent: 0, last: [9, 0, HAND_MISS.changed] })
    expect(recordAt(host, found.target).traits).toBe(traits)
    expect(recordAt(host, found.target).hand).toBeUndefined()
  }, TIMEOUT)

  test('a host whose bombard cursor has not started misses with catching up', () => {
    const host = opened()
    const found = findTarget(host, 'comet', 0, (p) => p.comet?.kind === 'water')
    delete recordAt(host, found.target).bin
    expect(handPreview(host.region, 1, 'comet', found.target, 0, 2).refusal).toBe(HAND_MISS.catchingUp)
    expect(handPreview(host.region, 1, 'comet', { ...found.target, sysId: found.target.sysId + 1 }, 0, 2).refusal).toBe(HAND_REFUSAL.gone)
  }, TIMEOUT)
})

describe('a comet on a civ\'s world', () => {
  test('a rising civ that has not left its world ends at the command\'s year, as the preview said', () => {
    const host = opened()
    const w = worldOf(host)
    const state = civStateOf(host.region)
    foundOnLivingSurface(host)
    const civ = w.live.map((id) => w.civs[id]).find((c) => c.stage === STAGE.rising && recordAt(host, { hostId: state.host[c.home], sysId: 0, slot: 0, moon: -1 }).life?.find((e) => e.slot === c.slot)?.mode === 1)
    if (civ === undefined) {
      throw new Error('no rising surface civ')
    }
    const target = { hostId: state.host[civ.home], sysId: w.graph.sys[civ.home], slot: civ.slot, moon: -1 }
    const preview = handPreview(host.region, 4, 'comet', target, 0, 2)
    expect({ refusal: preview.refusal, branch: preview.civ?.branch, cost: preview.cost }).toEqual({ refusal: 0, branch: LOSS.ends, cost: HAND.cost.minds })
    const year = host.region.civ!.year()
    send(host, 4, 'comet', { target, preview }, 0)
    expect({ stage: civ.stage, cause: civ.cause, ended: civ.ended }).toEqual({ stage: STAGE.ended, cause: END.worldLost, ended: year })
    expect(handStateOf(host.region).spent).toBe(HAND.cost.minds)
  }, TIMEOUT)
})

describe('replays, resumes and the no-power identity', () => {
  test('a power pending at a later year survives a resume: the resumed run equals the uninterrupted one', () => {
    const run = (resume: boolean): SimHost => {
      let host = opened()
      const found = findTarget(host, 'comet', 0, (p) => p.comet?.kind === 'water')
      host.region.enqueueAt({ type: 'hand', seq: 5, power: 'comet', ...found.target, arg: 0, expect: [...found.preview.key] }, host.region.civ!.year() + 3)
      if (resume) {
        const save = host.takeSave(0)
        host = new SimHost({ seed: host.region.seed, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
      }
      const goal = host.region.steps + 30
      while (host.region.steps < goal) {
        host.region.step()
      }
      return host
    }
    const straight = run(false)
    expect(handStateOf(straight.region).last).toEqual([5, 1, 0])
    expect(outcome(run(true))).toBe(outcome(straight))
  }, TIMEOUT)

  test('a strict resume from a save taken after applied powers, and a replay of the command log, equal the live run', () => {
    const host = opened()
    const start = loadRecord(FIXTURE_MINDS).snapshot.commandLog.length
    const water = findTarget(host, 'comet', 0, (p) => p.comet?.kind === 'water')
    send(host, 1, 'comet', water, 0)
    const shield = findTarget(host, 'shield', 0, () => true)
    send(host, 2, 'shield', shield, shield.preview.shield?.fromBin ?? 0)
    expect(handStateOf(host.region).last).toEqual([2, 1, 0])
    const save = host.takeSave(0)
    const resumed = new SimHost({ seed: host.region.seed, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
    const goal = host.region.steps + 40
    for (const h of [host, resumed]) {
      while (h.region.steps < goal) {
        h.region.step()
      }
    }
    const expected = outcome(host)
    expect(outcome(resumed)).toBe(expected)
    const replay = opened()
    replay.region.scheduleCommands(host.region.commandLog.slice(start))
    while (replay.region.steps < goal) {
      replay.region.step()
    }
    expect(outcome(replay)).toBe(expected)
  }, TIMEOUT)

  test('a preview writes nothing, and with no power used the snapshot equals the tree without the feature', () => {
    const host = opened()
    const plain = openSave(FIXTURE_MINDS, { disable: ['hand'] })
    plain.region.step()
    const before = serialize(host.region.snapshot())
    const reset = findTarget(host, 'comet', 0, (p) => p.comet?.kind === 'reset')
    findTarget(host, 'shield', 0, () => true)
    const reply = host.handle({ type: 'handPreview', seq: 6, power: 'comet', ...reset.target })
    expect(reply).toEqual({ type: 'handPreview', preview: handPreview(host.region, 6, 'comet', reset.target, 0, 2) })
    expect(serialize(host.region.snapshot()).equals(before)).toBe(true)
    for (let k = 0; k < 60; k++) {
      host.region.step()
      plain.region.step()
      expect(Array.from(handFrame(host.region))).toEqual([0, 0, 0, 0])
      handDigestOf(host.region)
    }
    expect(host.region.featureState.hand).toBeUndefined()
    expect(serialize(host.region.snapshot()).equals(serialize(plain.region.snapshot()))).toBe(true)
  }, TIMEOUT)
})

describe('the shield in the bombard fold', () => {
  test('it turns away exactly the scheduled base hits in its window, counts them, and drops itself once passed', () => {
    const host = opened()
    const { region } = host
    let checked = 0
    for (const [, record] of records(host)) {
      if (record.bornAt === undefined || checked > 0) {
        continue
      }
      const row = hazardRow(region.seed, record.sysId)
      const from = Math.max(0, Math.floor(record.bornAt))
      for (const planet of row.planets) {
        const hits = scheduledHits({ row, bornAt: record.bornAt, bin: from, never: record.never ?? 0, time: from, rate: 1, shields: [] }, planet.index, from, from + HAND.shieldBins)
        if (hits.length === 0 || checked > 0) {
          continue
        }
        const scratch: SystemRecord = { ...record, hand: { climate: 0, comet: 0, struck: -1, shields: [[planet.index, from, from + HAND.shieldBins, 0, 0]], marks: [] } }
        const shields = shieldsOf(scratch)
        const cursor = { bin: from, traits: 0 }
        foldBins(row, record.bornAt, cursor, from + HAND.shieldBins, Infinity, -1, record.never ?? 0, null, shields?.fold ?? null)
        expect(shields?.rows[0][3]).toBe(hits.length)
        settleShields(scratch, shields!, cursor.bin)
        expect(scratch.hand).toBeUndefined()
        checked++
      }
    }
    expect(checked).toBe(1)
  }, TIMEOUT)
})
