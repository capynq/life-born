import { describe, expect, test } from 'bun:test'
import { WORLD } from '../src/config'
import { bodyStateHash } from '../src/sim/stateHash'
import { SimHost } from '../src/worker/simHost'

const GOLDEN_HASH = 'e003eb6200a067fe'
const OLD_WORLD_HASH = '65551a9e8475d5b2'

function bodyHashAt600Steps(world?: { scale: number; voidContrast: number }): string {
  const host = new SimHost({ seed: 2, threads: 0, world })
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

  test('world=1 voids=0 still reproduces the old universe', () => {
    const saved = { scale: WORLD.scale, voidContrast: WORLD.voidContrast }
    try {
      expect(bodyHashAt600Steps({ scale: 1, voidContrast: 0 })).toBe(OLD_WORLD_HASH)
    } finally {
      Object.assign(WORLD, saved)
    }
  }, 60_000)
})
