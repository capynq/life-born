import { describe, expect, test } from 'bun:test'
import { DEFAULT_GOLDEN } from '../src/save/format'
import { bodyStateHash } from '../src/sim/stateHash'
import { SimHost } from '../src/worker/simHost'

const LONG = process.env.LONG_GOLDEN === '1'
const SHORT_STEPS = 9000
const LONG_STEPS = 36000
const DEFAULT_SEED1_GOLDEN = '426d430c2685b908'

function bodyHashAfter(seed: number, steps: number): string {
  const host = new SimHost({ seed, threads: 0 })
  host.handle({ type: 'command', command: { type: 'bang' } })
  const { region } = host
  while (region.steps < steps) {
    region.step()
  }
  return bodyStateHash(region.bodies)
}

describe('default universe golden: the expanding cosmos', () => {
  test('default options: seed 2, bang at step 0, 300 sim-s (9,000 steps) pins the exact body state', () => {
    expect(bodyHashAfter(2, SHORT_STEPS)).toBe(DEFAULT_GOLDEN)
  }, 60_000)

  test('default options: seed 1, bang at step 0, 3,000 steps pins the exact body state', () => {
    expect(bodyHashAfter(1, 3000)).toBe(DEFAULT_SEED1_GOLDEN)
  }, 60_000)

  test.skipIf(!LONG)('default options, seed 1, bang at step 0, 1200 sim-s pins the exact body state', () => {
    expect(bodyHashAfter(1, LONG_STEPS)).toBe('cc4b03a51a75a4a9')
  }, 300_000)

  test.skipIf(!LONG)('default options, seed 2, bang at step 0, 1200 sim-s pins the exact body state', () => {
    expect(bodyHashAfter(2, LONG_STEPS)).toBe('5cff55f355f27477')
  }, 300_000)
})
