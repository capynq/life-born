import { describe, expect, test } from 'bun:test'
import { lifeDigestOf } from '../src/features/life'
import { DEFAULT_GOLDEN } from '../src/save/format'
import { bodyStateHash } from '../src/sim/stateHash'
import { SimHost } from '../src/worker/simHost'

const LONG = process.env.LONG_GOLDEN === '1'
const SHORT_STEPS = 9000
const LONG_STEPS = 36000
const DEFAULT_SEED1_GOLDEN = '426d430c2685b908'

const DEFAULT_LIFE_DIGEST = '818b817a208a4236'
const LONG_LIFE_DIGEST = '86e1b2a4eb533d98'

function stateAfter(seed: number, steps: number): { hash: string; life: string } {
  const host = new SimHost({ seed, threads: 0 })
  host.handle({ type: 'command', command: { type: 'bang' } })
  const { region } = host
  while (region.steps < steps) {
    region.step()
  }
  return { hash: bodyStateHash(region.bodies), life: lifeDigestOf(region) }
}

const bodyHashAfter = (seed: number, steps: number): string => stateAfter(seed, steps).hash

describe('default universe golden: the expanding cosmos', () => {
  test('default options: seed 2, bang at step 0, 300 sim-s (9,000 steps) pins the exact body state', () => {
    expect(bodyHashAfter(2, SHORT_STEPS)).toBe(DEFAULT_GOLDEN)
  }, 60_000)

  test('default options: seed 2 at 9,000 steps pins the life digest (LB-7), with the body hash unmoved by life', () => {
    expect(stateAfter(2, SHORT_STEPS)).toEqual({ hash: DEFAULT_GOLDEN, life: DEFAULT_LIFE_DIGEST })
  }, 60_000)

  test('default options: seed 1, bang at step 0, 3,000 steps pins the exact body state', () => {
    expect(bodyHashAfter(1, 3000)).toBe(DEFAULT_SEED1_GOLDEN)
  }, 60_000)

  test.skipIf(!LONG)('default options, seed 1, bang at step 0, 1200 sim-s pins the exact body state', () => {
    expect(bodyHashAfter(1, LONG_STEPS)).toBe('cc4b03a51a75a4a9')
  }, 300_000)

  test.skipIf(!LONG)('default options, seed 2, bang at step 0, 1200 sim-s pins the exact body state and the life digest', () => {
    expect(stateAfter(2, LONG_STEPS)).toEqual({ hash: '8bceec0e178c1752', life: LONG_LIFE_DIGEST })
  }, 300_000)
})
