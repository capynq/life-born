import { describe, expect, test } from 'bun:test'
import { bodyStateHash } from '../src/sim/stateHash'
import { SimHost } from '../src/worker/simHost'

const CLASSIC_SEED1_GOLDEN = '0b443371e8279db5'
const PRE_FLIP_DEFAULT_GOLDEN = '44729f63683af46f'

describe('galaxy classic: an explicit classic option is today', () => {
  test('seed 1, bang at step 0, 3,000 steps pins the classic body state', () => {
    const host = new SimHost({ seed: 1, threads: 0, galaxy: 'classic' })
    host.handle({ type: 'command', command: { type: 'bang' } })
    const { region } = host
    while (region.steps < 3000) {
      region.step()
    }
    expect(bodyStateHash(region.bodies)).toBe(CLASSIC_SEED1_GOLDEN)
  }, 120_000)

  test('seed 2, bang at step 0, 9,000 steps pins the pre-flip default body state', () => {
    const host = new SimHost({ seed: 2, threads: 0, galaxy: 'classic' })
    host.handle({ type: 'command', command: { type: 'bang' } })
    const { region } = host
    while (region.steps < 9000) {
      region.step()
    }
    expect(bodyStateHash(region.bodies)).toBe(PRE_FLIP_DEFAULT_GOLDEN)
  }, 120_000)
})
