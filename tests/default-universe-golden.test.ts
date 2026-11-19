import { describe, expect, test } from 'bun:test'
import { DEFAULT_GOLDEN } from '../src/save/format'
import { bodyStateHash } from '../src/sim/stateHash'
import { SimHost, type SimHostOptions } from '../src/worker/simHost'

const LONG = process.env.LONG_GOLDEN === '1'
const SHORT_STEPS = 9000
const LONG_STEPS = 36000
const LEGACY_GOLDEN = 'c87498457357b741'
const DEFAULT_SEED1_GOLDEN = '015cfd8bb152f3b7'

function bodyHashAfter(seed: number, steps: number, extra: Partial<SimHostOptions> = {}): string {
  const host = new SimHost({ seed, threads: 0, ...extra })
  host.handle({ type: 'command', command: { type: 'bang' } })
  const { region } = host
  while (region.steps < steps) {
    region.step()
  }
  return bodyStateHash(region.bodies)
}

describe('default universe golden: the expanding cosmos is the default, the legacy universe is cosmos off', () => {
  test('default options are the cosmos: seed 2, bang at step 0, 300 sim-s (9,000 steps) pins the exact body state', () => {
    expect(bodyHashAfter(2, SHORT_STEPS)).toBe(DEFAULT_GOLDEN)
  }, 60_000)

  test('default options are the cosmos: seed 1, bang at step 0, 3,000 steps pins the exact body state', () => {
    expect(bodyHashAfter(1, 3000)).toBe(DEFAULT_SEED1_GOLDEN)
  }, 60_000)

  test('cosmos off is the legacy universe, central cap, birth mass and binaries on: seed 2, 9,000 steps', () => {
    expect(bodyHashAfter(2, SHORT_STEPS, { cosmos: false })).toBe(LEGACY_GOLDEN)
  }, 60_000)

  test.skipIf(!LONG)('cosmos off, seed 1, bang at step 0, 1200 sim-s pins the exact body state', () => {
    expect(bodyHashAfter(1, LONG_STEPS, { cosmos: false })).toBe('cc8bd7d5d3ec3121')
  }, 300_000)

  test.skipIf(!LONG)('cosmos off, seed 2, bang at step 0, 1200 sim-s pins the exact body state', () => {
    expect(bodyHashAfter(2, LONG_STEPS, { cosmos: false })).toBe('e1351cf281f7a4ae')
  }, 300_000)
})
