import { describe, expect, test } from 'bun:test'
import { GAME_SIM } from '../src/config'
import { bodyTotal, ledgerTotal, madeTotal, metalLedger, type MetalLedger } from '../src/features/metals'
import { Kind } from '../src/sim/bodies'
import { bodyStateHash } from '../src/sim/stateHash'
import { createGameRegion, SimHost } from '../src/worker/simHost'

const TIMEOUT = 300_000
const AUDIT_SECONDS = 300
const SAVE_STEP = 1800
const RESUME_STEP = 2400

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
})
