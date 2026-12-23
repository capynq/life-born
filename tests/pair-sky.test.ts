import { describe, expect, test } from 'bun:test'
import { Framebuffer } from '../src/render/framebuffer'
import { buildCloseScene, CloseRigs, LAYER_FOCUS, type CloseInput } from '../src/render/closeScene'
import { drawPairDot, glowMassOf } from '../src/render/pairs'
import { drawStar } from '../src/render/stars'
import { orbitOf, PAIR_STAGE_CODE, regimeOf, type Regime } from '../src/systems/binary'
import { equivalentMass, pairDisplayOf, type PairDisplay } from '../src/systems/pairDisplay'
import { generateSystem, starLight } from '../src/systems'

const SEED = 21
const RINGED_PLANET = 4
const VIEW_W = 480
const VIEW_H = 360
const ZOOM = 2000

function pairOfRegime(regime: Regime, mA: number, mB: number): PairDisplay {
  for (let id = 1000; ; id++) {
    if (regimeOf(SEED, id) !== regime) {
      continue
    }
    const pair = pairDisplayOf(SEED, id, PAIR_STAGE_CODE.pair, mA, mB, orbitOf(SEED, id).a0)
    if (pair !== null) {
      return pair
    }
  }
}

function closeInput(pair: PairDisplay | null): CloseInput {
  return {
    starId: 1,
    spec: generateSystem(SEED),
    starSeed: SEED,
    planetIndex: RINGED_PLANET,
    moonIndex: -1,
    mass: pair === null ? 12 : pair.lightMass,
    zoom: ZOOM,
    time: 3.2,
    viewW: VIEW_W,
    viewH: VIEW_H,
    pair,
  }
}

describe('galaxy halo of a pair', () => {
  test('wide pairs keep the habitable-zone light of the primary but glow with both stars', () => {
    const pair = pairOfRegime('wide', 12, 7)
    expect(pair.lightMass).toBeCloseTo(equivalentMass(starLight(12).lum), 9)
    expect(glowMassOf(pair)).toBeCloseTo(equivalentMass(starLight(12).lum + starLight(7).lum), 9)
    expect(glowMassOf(pair)).toBeGreaterThan(pair.lightMass)
  })

  test('from afar a pair is one star with the summed light', () => {
    for (const regime of ['close', 'mid', 'wide'] as const) {
      const pair = pairOfRegime(regime, 12, 7)
      const fromPair = new Framebuffer(40, 40)
      const fromStar = new Framebuffer(40, 40)
      drawPairDot(fromPair, 20, 20, pair, { a: 2, b: 0, giant: false }, 1.5, 77, 1)
      drawStar(fromStar, 20, 20, 2, pair.mA, 1.5, 77, 1, glowMassOf(pair))
      expect(Array.from(fromPair.emissive)).toEqual(Array.from(fromStar.emissive))
      expect(Array.from(fromPair.pixels)).toEqual(Array.from(fromStar.pixels))
    }
  })
})

describe('a pair in a planet close-up', () => {
  test('no copy of either sun: the map draws both stars where they are (LB-136)', () => {
    for (const pair of [null, pairOfRegime('wide', 12, 7), pairOfRegime('close', 12, 7)]) {
      expect(buildCloseScene(new CloseRigs(), closeInput(pair))?.self).toBeUndefined()
    }
  })

  test('the planet keeps its light from the primary', () => {
    const pair = pairOfRegime('wide', 12, 7)
    const lit = buildCloseScene(new CloseRigs(), closeInput(pair))
    const plain = buildCloseScene(new CloseRigs(), closeInput(null))
    const litFocus = lit?.actors.find((a) => a.layer === LAYER_FOCUS)
    const plainFocus = plain?.actors.find((a) => a.layer === LAYER_FOCUS)
    expect(litFocus?.light).toEqual(plainFocus?.light)
  })
})
