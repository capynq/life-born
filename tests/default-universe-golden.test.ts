import { describe, expect, test } from 'bun:test'
import { lifeDigestOf, planetLifeDigestOf } from '../src/features/life'
import { DEFAULT_GOLDEN } from '../src/save/format'
import { bodyStateHash } from '../src/sim/stateHash'
import { SimHost } from '../src/worker/simHost'

const LONG = process.env.LONG_GOLDEN === '1'
const SHORT_STEPS = 9000
const LONG_STEPS = 36000
const DEFAULT_SEED1_GOLDEN = '426d430c2685b908'

const DEFAULT_LIFE_DIGEST = 'b6dd864cceba0e28'
const LONG_LIFE_DIGEST = 'a5a74b2dc391b8e1'
/* The planets' part of the life digest, which moon and rogue life (LB-8 P2c) must not move: the life digests from before moons. */
const DEFAULT_PLANET_LIFE_DIGEST = 'ef4c466bb9e2423f'
const LONG_PLANET_LIFE_DIGEST = '1061d96220e584be'

function stateAfter(seed: number, steps: number): { hash: string; planetLife: string; life: string } {
  const host = new SimHost({ seed, threads: 0 })
  host.handle({ type: 'command', command: { type: 'bang' } })
  const { region } = host
  while (region.steps < steps) {
    region.step()
  }
  return { hash: bodyStateHash(region.bodies), planetLife: planetLifeDigestOf(region), life: lifeDigestOf(region) }
}

const bodyHashAfter = (seed: number, steps: number): string => stateAfter(seed, steps).hash

describe('default universe golden: the expanding cosmos', () => {
  test('default options: seed 2, bang at step 0, 300 sim-s (9,000 steps) pins the exact body state', () => {
    expect(bodyHashAfter(2, SHORT_STEPS)).toBe(DEFAULT_GOLDEN)
  }, 60_000)

  test('default options: seed 2 at 9,000 steps pins the life digest (LB-7), with the body hash unmoved by life and the planets\' part unmoved by moons and rogues', () => {
    const state = stateAfter(2, SHORT_STEPS)
    expect({ hash: state.hash, planetLife: state.planetLife }).toEqual({ hash: DEFAULT_GOLDEN, planetLife: DEFAULT_PLANET_LIFE_DIGEST })
    expect(state.life).toBe(DEFAULT_LIFE_DIGEST)
  }, 60_000)

  test('default options: seed 1, bang at step 0, 3,000 steps pins the exact body state', () => {
    expect(bodyHashAfter(1, 3000)).toBe(DEFAULT_SEED1_GOLDEN)
  }, 60_000)

  test.skipIf(!LONG)('default options, seed 1, bang at step 0, 1200 sim-s pins the exact body state', () => {
    expect(bodyHashAfter(1, LONG_STEPS)).toBe('335fd90e25496c9a')
  }, 300_000)

  test.skipIf(!LONG)('default options, seed 2, bang at step 0, 1200 sim-s pins the exact body state and the life digest', () => {
    const state = stateAfter(2, LONG_STEPS)
    expect({ hash: state.hash, planetLife: state.planetLife }).toEqual({ hash: 'fc8a0039ed04f925', planetLife: LONG_PLANET_LIFE_DIGEST })
    expect(state.life).toBe(LONG_LIFE_DIGEST)
  }, 300_000)
})
