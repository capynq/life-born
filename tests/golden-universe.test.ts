import { describe, expect, test } from 'bun:test'
import { WORLD } from '../src/config'
import { bodyStateHash } from '../src/sim/stateHash'
import { SimHost, type SimHostOptions } from '../src/worker/simHost'

const GOLDEN_HASH = '2742290bec16d0e7'
const PRE_FLIP_HASH = 'cf60adff5c2ca88b'
const OLD_WORLD_HASH = '65551a9e8475d5b2'
const PRE_FLIP = { smbh: false, keepBirthMass: false, binaries: false, envelopeEscapes: false } as const

function bodyHashAt600Steps(extra: Partial<SimHostOptions> = {}): string {
  const host = new SimHost({ seed: 2, threads: 0, cosmos: false, ...extra })
  host.handle({ type: 'command', command: { type: 'bang' } })
  const { region } = host
  while (region.steps < 600) {
    region.step()
  }
  return bodyStateHash(region.bodies)
}

describe('golden universe', () => {
  test('seed 2, bang at step 0, 600 steps, threads off pins the exact body state', () => {
    expect(bodyHashAt600Steps()).toBe(GOLDEN_HASH)
  }, 60_000)

  test('with the cap and birth mass switched off it still reproduces the pre-flip universe', () => {
    expect(bodyHashAt600Steps(PRE_FLIP)).toBe(PRE_FLIP_HASH)
  }, 60_000)

  test('world=1 voids=0 still reproduces the old universe', () => {
    const saved = { scale: WORLD.scale, voidContrast: WORLD.voidContrast }
    try {
      Object.assign(WORLD, { scale: 1, voidContrast: 0 })
      expect(bodyHashAt600Steps(PRE_FLIP)).toBe(OLD_WORLD_HASH)
    } finally {
      Object.assign(WORLD, saved)
    }
  }, 60_000)
})
