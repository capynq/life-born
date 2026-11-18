import { describe, expect, test } from 'bun:test'
import { hiddenMaskOf } from '../src/features/binaries'
import { lostCause } from '../src/systems/lost'
import { pairOf, PAIR_STAGE_CODE, type Regime } from '../src/systems/binary'
import { pairDisplayOf, pairKeepsPlanet } from '../src/systems/pairDisplay'
import { systemOfStar } from '../src/systems/seed'

const REGIMES: readonly Regime[] = ['close', 'mid', 'wide']
const SEEDS = [1, 2, 3]
const IDS = 600
const PAIR_MASS = 20

describe('a pair hides the same planets on the worker and on the page', () => {
  for (const regime of REGIMES) {
    test(`${regime} pairs: the worker's hidden set equals the page's undrawn set`, () => {
      let pairs = 0
      let hidden = 0
      for (const seed of SEEDS) {
        for (let id = 1; id <= IDS; id++) {
          const pair = pairOf(seed, id, PAIR_MASS)
          if (!pair.binary || pair.regime !== regime) {
            continue
          }
          pairs++
          const bits = hiddenMaskOf(seed, id, pair)
          const display = pairDisplayOf(seed, id, PAIR_STAGE_CODE.pair, pair.mA, pair.mB, pair.a0)
          expect(display).not.toBeNull()
          if (display === null) {
            continue
          }
          for (const planet of systemOfStar(seed, id).planets) {
            const workerHides = planet.index < 32 && ((bits >>> planet.index) & 1) === 1
            const pageHides = !pairKeepsPlanet(display, planet)
            expect(pageHides).toBe(workerHides)
            expect(lostCause(planet, bits, 0) !== null).toBe(workerHides)
            if (workerHides) {
              hidden++
            }
          }
        }
      }
      expect(pairs).toBeGreaterThan(0)
      if (regime !== 'close') {
        expect(hidden).toBeGreaterThan(0)
      }
    })
  }
})
