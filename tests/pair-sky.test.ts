import { describe, expect, test } from 'bun:test'
import { Framebuffer } from '../src/render/framebuffer'
import { buildCloseScene, CloseRigs, LAYER_FOCUS, SUN_PAIR_SPACING_PX, type CloseInput } from '../src/render/closeScene'
import { drawPairDot, glowMassOf } from '../src/render/pairs'
import { drawStar } from '../src/render/stars'
import { orbitOf, PAIR_STAGE_CODE, regimeOf, type Regime } from '../src/systems/binary'
import { equivalentMass, pairDisplayOf, pairPhase, type PairDisplay } from '../src/systems/pairDisplay'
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
      drawPairDot(fromPair, 20, 20, 0.5, pair, { a: 2, b: 0, giant: false }, undefined, 1.5, 77, 0, 0, 1)
      drawStar(fromStar, 20, 20, 2, pair.mA, 1.5, 77, 1, glowMassOf(pair))
      expect(Array.from(fromPair.emissive)).toEqual(Array.from(fromStar.emissive))
      expect(Array.from(fromPair.pixels)).toEqual(Array.from(fromStar.pixels))
    }
  })
})

describe('companion suns in a planet close-up', () => {
  test('no pair means no suns and no change to the focus light', () => {
    const scene = buildCloseScene(new CloseRigs(), closeInput(null))
    expect(scene).not.toBeNull()
    expect(scene?.suns).toEqual([])
  })

  test('a wide pair puts the host on the light bearing and the companion on the phase bearing, outside the planet', () => {
    const pair = pairOfRegime('wide', 12, 7)
    const scene = buildCloseScene(new CloseRigs(), closeInput(pair))
    const focus = scene?.actors.find((a) => a.layer === LAYER_FOCUS)
    expect(focus).toBeDefined()
    expect(scene?.suns.length).toBe(2)
    const sun = scene?.suns[1]
    if (sun === undefined || focus === undefined) {
      return
    }
    expect(Math.hypot(sun.x - focus.sx, sun.y - focus.sy)).toBeGreaterThan(focus.r)
    const bearing = Math.atan2(sun.y - focus.sy, sun.x - focus.sx)
    const phase = pairPhase(pair, 3.2)
    expect(Math.cos(bearing - phase)).toBeCloseTo(1, 9)
    expect(sun.dwarf).toBe(false)
  })

  test('a close pair puts two suns a few pixels apart', () => {
    const pair = pairOfRegime('close', 12, 7)
    const scene = buildCloseScene(new CloseRigs(), closeInput(pair))
    expect(scene?.suns.length).toBe(2)
    const [a, b] = scene?.suns ?? []
    if (a === undefined || b === undefined) {
      return
    }
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(SUN_PAIR_SPACING_PX, 9)
    const focus = scene?.actors.find((actor) => actor.layer === LAYER_FOCUS)
    if (focus === undefined) {
      return
    }
    const total = pair.mA + pair.mB
    const mx = (pair.mA * a.x + pair.mB * b.x) / total - focus.sx
    const my = (pair.mA * a.y + pair.mB * b.y) / total - focus.sy
    const len = Math.hypot(mx, my)
    expect((mx * focus.light.x + my * focus.light.y) / len).toBeCloseTo(1, 9)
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
