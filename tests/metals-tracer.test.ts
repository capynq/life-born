import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { deserialize } from 'node:v8'
import { gunzipSync } from 'node:zlib'
import { GAME_SIM } from '../src/config'
import { bodyTotal, ledgerTotal, madeTotal, metalLedger, METALS_ID, type MetalLedger } from '../src/features/metals'
import { Kind } from '../src/sim/bodies'
import { bodyStateHash } from '../src/sim/stateHash'
import { optionsAtRules, universeKey, type SaveRecord, type UniverseOptions } from '../src/save/format'
import { configUniverseDefaults, optionsFromSearch } from '../src/save/boot'
import { isOlderUniverse, upgradeRecord } from '../src/save/migrate'
import { createGameRegion, openSimHost, SimHost } from '../src/worker/simHost'

const TIMEOUT = 300_000
const AUDIT_SECONDS = 300
const NEUTRAL_SECONDS = 120
const SAVE_STEP = 1800
const RESUME_STEP = 2400
const OLD_FIXTURE = new URL('./fixtures/save-0d09c47.v8.gz', import.meta.url).pathname

function stepsFor(seconds: number): number {
  return Math.round(seconds / GAME_SIM.dt)
}

function metalById(host: SimHost): Map<number, number> {
  const { bodies } = host.region
  const out = new Map<number, number>()
  for (let i = 0; i < bodies.count; i++) {
    out.set(bodies.id[i], bodies.metal[i])
  }
  return out
}

describe('the metals tracer', () => {
  test('metal in bodies plus ledgers equals metal made, to 1e-9 over 300 s (seed 1)', () => {
    const region = createGameRegion(1, {})
    region.enqueue({ type: 'bang' })
    let worst = 0
    const total = stepsFor(AUDIT_SECONDS)
    for (let s = 1; s <= total; s++) {
      region.step()
      if (s % 150 === 0) {
        worst = Math.max(worst, Math.abs(bodyTotal(region) + ledgerTotal(region) - madeTotal(metalLedger(region))))
      }
    }
    const ledger = metalLedger(region)
    expect(worst).toBeLessThan(1e-9)
    expect(ledger.made.prompt).toBeGreaterThan(1)
    expect(ledger.made.cc).toBeGreaterThan(0)
    let gasMetal = 0
    for (let i = 0; i < region.bodies.count; i++) {
      if (region.bodies.kind[i] === Kind.Dust) {
        gasMetal += region.bodies.metal[i]
      }
    }
    expect(gasMetal).toBeGreaterThan(0)
  }, TIMEOUT)

  test('?metals=off and the default give the same body state at 120 s (seed 2)', () => {
    const on = createGameRegion(2, {})
    const off = createGameRegion(2, { metals: 'off' })
    on.enqueue({ type: 'bang' })
    off.enqueue({ type: 'bang' })
    const total = stepsFor(NEUTRAL_SECONDS)
    for (let s = 0; s < total; s++) {
      on.step()
      off.step()
    }
    expect(Object.hasOwn(on.featureState, METALS_ID)).toBe(true)
    expect(Object.hasOwn(off.featureState, METALS_ID)).toBe(false)
    expect(madeTotal(metalLedger(on))).toBeGreaterThan(0)
    expect(bodyStateHash(on.bodies)).toBe(bodyStateHash(off.bodies))
  }, TIMEOUT)

  test('save and resume keep the metal column and the metals ledger exactly', () => {
    const live = new SimHost({ seed: 2, threads: 0 })
    live.handle({ type: 'command', command: { type: 'bang' } })
    while (live.region.steps < SAVE_STEP) {
      live.region.step()
    }
    const save = structuredClone(live.takeSave(0))
    const atSave = metalById(live)
    const ledgerAtSave = structuredClone(metalLedger(live.region))
    expect([...atSave.values()].some((m) => m > 0)).toBe(true)

    const resumed = new SimHost({ seed: 2, threads: 0, resume: { snapshot: save.snapshot, host: save.host } })
    expect(resumed.region.steps).toBe(SAVE_STEP)
    expect(metalById(resumed)).toEqual(atSave)
    expect(metalLedger(resumed.region)).toEqual(ledgerAtSave)

    while (live.region.steps < RESUME_STEP) {
      live.region.step()
    }
    while (resumed.region.steps < RESUME_STEP) {
      resumed.region.step()
    }
    expect(metalById(resumed)).toEqual(metalById(live))
    expect(metalLedger(resumed.region) as MetalLedger).toEqual(metalLedger(live.region))
    expect(bodyStateHash(resumed.region.bodies)).toBe(bodyStateHash(live.region.bodies))
  }, TIMEOUT)

  test('an old save loads with metal 0 and a fresh ledger, and keeps its key under the tracer', () => {
    const record = deserialize(gunzipSync(readFileSync(OLD_FIXTURE))) as SaveRecord
    const upgraded = upgradeRecord(record).record
    expect(upgraded.options.metals).toBe('trace')
    expect(universeKey(record.seed, optionsAtRules(record.options, record.rules))).toBe(record.key)
    const opened = openSimHost({ seed: record.seed, threads: 0, metals: upgraded.options.metals, resume: { snapshot: record.snapshot, host: record.host, tolerant: isOlderUniverse(record) } })
    expect(opened.ok).toBe(true)
    if (!opened.ok) {
      return
    }
    const { host } = opened
    expect(host.migrated?.missingFeatureState).toContain(METALS_ID)
    expect(bodyTotal(host.region)).toBe(0)
    expect(madeTotal(metalLedger(host.region))).toBe(0)
    for (let i = 0; i < 300; i++) {
      host.region.step()
    }
    expect(Math.abs(bodyTotal(host.region) + ledgerTotal(host.region) - madeTotal(metalLedger(host.region)))).toBeLessThan(1e-9)
  }, TIMEOUT)

  test('the switch: the default is trace and keeps the key, ?metals=off changes it', () => {
    const defaults = configUniverseDefaults()
    expect(defaults.metals).toBe('trace')
    const plain: UniverseOptions = optionsFromSearch('', defaults)
    const off: UniverseOptions = optionsFromSearch('?metals=off', defaults)
    const { metals: _omitted, ...missing } = plain
    expect(plain.metals).toBe('trace')
    expect(off.metals).toBe('off')
    expect(universeKey(1, plain)).toBe(universeKey(1, missing as UniverseOptions))
    expect(universeKey(1, off)).not.toBe(universeKey(1, plain))
  })
})
