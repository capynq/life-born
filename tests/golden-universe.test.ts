import { describe, expect, test } from 'bun:test'
import { bodyStateHash } from '../src/sim/stateHash'
import { SimHost } from '../src/worker/simHost'

const GOLDEN_HASH = '65551a9e8475d5b2'

describe('golden universe', () => {
  test('seed 2, bang at step 0, 600 steps, threads off pins the exact body state', () => {
    const host = new SimHost({ seed: 2, threads: 0 })
    host.handle({ type: 'command', command: { type: 'bang' } })
    const { region } = host
    while (region.steps < 600) {
      region.step()
    }
    expect(bodyStateHash(region.bodies)).toBe(GOLDEN_HASH)
  }, 60_000)
})
