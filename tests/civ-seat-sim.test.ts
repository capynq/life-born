import { describe, expect, test } from 'bun:test'
import { civDigestOf, civStateOf, REFRESH_STEPS, seatCandidate, seatForLoss } from '../src/features/civs'
import { CIV_ROW_COLUMNS, civFrame } from '../src/features/civs/frame'
import { noteImpact, SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { bodyStateHash } from '../src/sim/stateHash'
import { BIN_S } from '../src/systems/bombardment'
import { STAGE } from '../src/systems/civ/config'
import { seatOf, type Seat } from '../src/systems/civ/seat'
import type { Civ, CivWorld } from '../src/systems/civ/types'
import { MINDS_RUNG, openLife } from '../src/systems/life'
import { moonDrawSlot, rogueDrawSlot } from '../src/systems/moons'
import { specFor } from '../src/systems/specMemo'
import { RULES_VERSION } from '../src/save/format'
import { isOlderUniverse, upgradeRecord } from '../src/save/migrate'
import { SimHost } from '../src/worker/simHost'
import { FIXTURE_COARSE, FIXTURE_MINDS, loadRecord, openSave, settle, worldOf } from './helpers/civSim'

/* The civ home rules in the sim (P2a, powers design 2.4): a natural fall on a starfaring civ's birth world moves its seat to a living colony world, a resume after the move equals the uninterrupted run, the lost world is returned to once safe, and moon or rogue life never reaches a civ. */

const TIMEOUT = 300_000
const HIT_SPAN = 16

function recordOf(host: SimHost, hostId: number): SystemRecord {
  const record = host.region.component<SystemRecord>(SYSTEM_COMPONENT).get(hostId)
  if (record === undefined) {
    throw new Error(`no record on ${hostId}`)
  }
  return record
}

const alive = (record: SystemRecord, slot: number): boolean => record.life?.some((e) => e.slot === slot && e.mode !== 0 && e.rung >= MINDS_RUNG) === true

/* A starfaring civ of the coarse fixture whose birth world still carries minds and whose lights hold a living colony world. */
function movable(host: SimHost): { w: CivWorld; civ: Civ; seat: Seat } {
  host.region.step()
  const w = worldOf(host)
  const state = civStateOf(host.region)
  for (const id of w.live) {
    const civ = w.civs[id]
    const hostId = state.host[civ.home]
    if (civ.stage !== STAGE.starfaring || hostId < 0 || !alive(recordOf(host, hostId), civ.slot)) {
      continue
    }
    const seat = seatForLoss(host.region, state, w, civ)
    if (seat !== null) {
      return { w, civ, seat }
    }
  }
  throw new Error('no starfaring civ with a living colony world in the coarse fixture')
}

/* A sterilising hit on the birth world, through life's own impact hook (the bombard pass's path), timed `ago` game-s back so the return's calm can be met in a short run. */
function sterilise(host: SimHost, civ: Civ, ago: number): void {
  const { region } = host
  const hostId = civStateOf(region).host[civ.home]
  const record = recordOf(host, hostId)
  const planet = specFor(region.seed, record.sysId).planets[civ.slot]
  const bin = Math.floor(region.time / BIN_S) - 1
  record.hit = (Math.floor((region.time - ago) / BIN_S) + 1) * HIT_SPAN + 8 + civ.slot
  noteImpact(region, { hostId, record, planet, tier: 4, shower: false, bin, traits: record.traits ?? 0, live: true })
}

function outcome(host: SimHost): string {
  settle(host)
  return `${host.region.steps}|${bodyStateHash(host.region.bodies)}|${civDigestOf(host.region)}`
}

function stepTo(host: SimHost, steps: number): void {
  while (host.region.steps < steps) {
    host.region.step()
  }
}

describe('a natural loss of a starfaring civ\'s birth world', () => {
  test('moves its seat and capital to the candidate, and a resume after the move equals the uninterrupted run', () => {
    const host = openSave(FIXTURE_COARSE)
    const { civ, seat } = movable(host)
    const year = host.region.civ!.year()
    sterilise(host, civ, 0)
    host.region.step()
    expect({ seat: seatOf(civ), capital: civ.capital, lost: [civ.lostLight, civ.lostSlot] }).toEqual({ seat, capital: seat.light, lost: [civ.home, civ.slot] })
    expect(civ.lostAt).toBeGreaterThanOrEqual(year)
    const save = host.takeSave(0)
    const resumed = new SimHost({ seed: host.region.seed, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
    const goal = host.region.steps + REFRESH_STEPS
    stepTo(host, goal)
    stepTo(resumed, goal)
    expect(outcome(resumed)).toBe(outcome(host))
    expect(worldOf(resumed).civs[civ.id].seatLight).toBe(seat.light)
  }, TIMEOUT)

  test('the lost world is returned to once it is safe: the hit is old, the loss 10 Myr behind, at a refresh', () => {
    const host = openSave(FIXTURE_COARSE)
    const { civ } = movable(host)
    sterilise(host, civ, 60)
    host.region.step()
    expect(civ.lostAt).toBeGreaterThanOrEqual(0)
    stepTo(host, host.region.steps + 2 * REFRESH_STEPS)
    expect(civ.lostAt).toBe(-1)
    expect(civ.lostLight).toBe(civ.home)
  }, TIMEOUT)
})

describe('moon and rogue life never reach a civ', () => {
  test('a moon or rogue minds event founds no civ and is no home loss', () => {
    const host = openSave(FIXTURE_MINDS)
    host.region.step()
    const w = worldOf(host)
    const civ = w.civs[0]
    const state = civStateOf(host.region)
    const hostId = state.host[civ.home]
    const index = host.region.bodies.indexOf(hostId)
    const at = { sysId: w.graph.sys[civ.home], hostId, x: host.region.bodies.x[index], y: host.region.bodies.y[index], mode: 1 }
    const civs = w.civs.length
    const births = w.births.length
    for (const slot of [moonDrawSlot(civ.slot, 0), moonDrawSlot(civ.slot + 1, 2), rogueDrawSlot(civ.slot)]) {
      host.region.events.emit('lifeRose', { ...at, index: slot, from: MINDS_RUNG - 1, to: MINDS_RUNG })
      host.region.events.emit('lifeFell', { ...at, index: slot, from: MINDS_RUNG, to: 0, cause: 1 })
    }
    host.region.step()
    settle(host)
    expect({ civs: w.civs.length, births: w.births.length, stage: civ.stage }).toEqual({ civs, births, stage: STAGE.rising })
  }, TIMEOUT)

  test('a living moon is never a seat candidate', () => {
    const host = openSave(FIXTURE_COARSE)
    const { w, civ } = movable(host)
    const state = civStateOf(host.region)
    for (let s = 0; s < w.lights.count; s++) {
      if (w.lights.civ[s] !== civ.id || state.host[w.lights.light[s]] < 0) {
        continue
      }
      const record = recordOf(host, state.host[w.lights.light[s]])
      record.life = [...(record.life ?? []), { ...openLife(moonDrawSlot(0, 0), 1, 0), rung: MINDS_RUNG - 1 }]
    }
    const seat = seatCandidate(host.region, state, w, civ, seatOf(civ))
    expect(seat === null || seat.slot < 8).toBe(true)
  }, TIMEOUT)
})

describe('the coarse fixture under rules 13 and on', () => {
  test('a rules-12 save upgrades with no-op steps, loads tolerantly and steps, each civ seated on its birth world', () => {
    const record = loadRecord(FIXTURE_COARSE)
    expect(record.rules).toBe(12)
    const upgraded = upgradeRecord(record)
    expect({ rules: upgraded.record.rules, steps: upgraded.steps, older: isOlderUniverse(record) }).toEqual({ rules: RULES_VERSION, steps: [12, 13, 14, 15, 16, 17, 18, 19, 20], older: true })
    expect(upgraded.record.snapshot).toBe(record.snapshot)
    const host = new SimHost({ seed: record.seed, threads: 0, resume: { snapshot: upgraded.record.snapshot, host: upgraded.record.host, tolerant: true } })
    stepTo(host, host.region.steps + REFRESH_STEPS)
    const w = worldOf(host)
    const state = civStateOf(host.region)
    expect(w.live.length).toBeGreaterThan(0)
    const rows = civFrame(host.region).civRows
    w.live.forEach((id, k) => {
      const civ = w.civs[id]
      expect(['seatLight', 'seatSlot', 'lostLight', 'lostSlot', 'lostAt'].filter((key) => key in civ)).toEqual([])
      expect(seatOf(civ)).toEqual({ light: civ.home, slot: civ.slot })
      const o = k * CIV_ROW_COLUMNS
      expect(Array.from(rows.subarray(o + 19, o + 24))).toEqual([state.host[civ.home], civ.slot, -1, -1, -1])
    })
    expect(host.region.featureState.hand).toBeUndefined()
  }, TIMEOUT)
})
