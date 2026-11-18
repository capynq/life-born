import { afterEach, describe, expect, test } from 'bun:test'
import { BANG, COSMIC, EXPANSION, VOID_CONTRAST_DEFAULT, WORLD, WORLD_SCALE_DEFAULT } from '../src/config'
import { displacementField, lagrangianPoints, type CosmicParams } from '../src/features/bang/cosmic'
import { expansionEquilibrium, scaledBang, scaledCosmic, scaledExpansion } from '../src/features/world'
import { parseWorldParams } from '../src/ui/params'
import { Rng } from '../src/sim/rng'

const original = { scale: WORLD.scale, voidContrast: WORLD.voidContrast }

afterEach(() => {
  Object.assign(WORLD, original)
})

describe('world scale switch', () => {
  test('the default world is the bigger void world', () => {
    expect(WORLD_SCALE_DEFAULT).toBe(1.5)
    expect(VOID_CONTRAST_DEFAULT).toBe(0.08)
    expect(WORLD.scale).toBe(WORLD_SCALE_DEFAULT)
    expect(WORLD.voidContrast).toBe(VOID_CONTRAST_DEFAULT)
    expect(parseWorldParams('')).toEqual({ scale: 1.5, voidContrast: 0.08 })
  })

  test('the old world (world=1, voids=0) is one scale unit with no void modes', () => {
    expect(parseWorldParams('?world=1&voids=0')).toEqual({ scale: 1, voidContrast: 0 })
    Object.assign(WORLD, { scale: 1, voidContrast: 0 })
    expect(scaledCosmic()).toEqual({ ...COSMIC })
    expect(scaledExpansion()).toEqual({ ...EXPANSION })
    expect(scaledBang()).toEqual({ ...BANG })
  })

  test('scaling multiplies the large-scale layout and keeps the expansion equilibrium linear in the boundary', () => {
    Object.assign(WORLD, { scale: 1.5 })
    expect(scaledCosmic().radius).toBeCloseTo(1.5 * COSMIC.radius, 9)
    expect(scaledBang().discRadius).toBeCloseTo(1.5 * BANG.discRadius, 9)
    expect(scaledExpansion().boundaryRadius).toBeCloseTo(1.5 * EXPANSION.boundaryRadius, 9)
    const base = expansionEquilibrium(EXPANSION.lambda, EXPANSION.boundaryStiffness, EXPANSION.boundaryRadius)
    const scaled = expansionEquilibrium(EXPANSION.lambda, EXPANSION.boundaryStiffness, scaledExpansion().boundaryRadius)
    expect(scaled / base).toBeCloseTo(1.5, 9)
    const r = scaled
    const confinement = EXPANSION.boundaryStiffness * (r - scaledExpansion().boundaryRadius)
    expect(EXPANSION.lambda * r).toBeCloseTo(confinement, 9)
  })

  test('void modes add a displacement whose rms is the contrast times the world radius', () => {
    const params: CosmicParams = { ...COSMIC, radius: COSMIC.radius * 1.5, minWavelength: COSMIC.minWavelength * 1.5, maxWavelength: COSMIC.maxWavelength * 1.5 }
    const points = lagrangianPoints(new Rng(9), 400, params.radius)
    Object.assign(WORLD, { voidContrast: 0 })
    const plain = displacementField(new Rng(3), params, points.x, points.y)
    Object.assign(WORLD, { voidContrast: 0.1 })
    const voided = displacementField(new Rng(3), params, points.x, points.y)
    let sumSq = 0
    for (let i = 0; i < points.x.length; i++) {
      const [ax, ay] = plain(points.x[i], points.y[i])
      const [bx, by] = voided(points.x[i], points.y[i])
      sumSq += (bx - ax) ** 2 + (by - ay) ** 2
    }
    const rms = Math.sqrt(sumSq / points.x.length)
    expect(rms / params.radius).toBeCloseTo(0.1, 6)
  })
})
