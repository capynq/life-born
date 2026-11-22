import { describe, expect, test } from 'bun:test'
import { bodyStateHash } from '../src/sim/stateHash'
import { SimHost } from '../src/worker/simHost'

const LONG = process.env.LONG_GOLDEN === '1'
const SHORT_STEPS = 9000
const LONG_STEPS = 36000

function bodyHashAfter(seed: number, steps: number): string {
  const host = new SimHost({ seed, threads: 0, cosmos: false, ...PRE_FLIP })
  host.handle({ type: 'command', command: { type: 'bang' } })
  const { region } = host
  while (region.steps < steps) {
    region.step()
  }
  return bodyStateHash(region.bodies)
}

const PRE_FLIP = { smbh: false, keepBirthMass: false, binaries: false, envelopeEscapes: false } as const

describe('halos-off golden universe, long run', () => {
  test('seed 2, bang at step 0, 300 sim-s (9,000 steps) pins the exact body state', () => {
    expect(bodyHashAfter(2, SHORT_STEPS)).toBe('d3756da04c0e22ac')
  }, 60_000)

  test.skipIf(!LONG)('seed 1, bang at step 0, 1200 sim-s pins the exact body state', () => {
    expect(bodyHashAfter(1, LONG_STEPS)).toBe('cfd8ea8670346e72')
  }, 300_000)

  test.skipIf(!LONG)('seed 2, bang at step 0, 1200 sim-s pins the exact body state', () => {
    expect(bodyHashAfter(2, LONG_STEPS)).toBe('91bd6f6b524b93af')
  }, 300_000)
})
