import { describe, expect, test } from 'bun:test'
import { closeLightInto, CloseGlobe, type CompanionLight } from '../src/render/closeGlobe'
import { companionLightFor } from '../src/render/closeScene'
import { Framebuffer } from '../src/render/framebuffer'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { planetSeed, representativeTempK, samplePlanet } from '../src/surface'
import { companionStrength, type PairDisplay } from '../src/systems/pairDisplay'

const STAR = 101
const R = 100
const DEG = Math.PI / 180
const CAP = 0.05

function slotFor(): PortraitSurface {
  const seed = planetSeed(STAR, 3)
  const planet = samplePlanet('temperate', seed)
  planet.period = 1000
  const slot = new PortraitSurface()
  slot.select(planet, 'temperate', STAR, 3, representativeTempK('temperate'), 0.25)
  return slot
}

function wide(a0: number, mB = 7.2): PairDisplay {
  return { regime: 'wide', stage: 'pair', mA: 12, mB, sep: 1, lum: 1, lightMass: 12, a0, e: 0, omega: 0, m0: 0 }
}

function render(globe: CloseGlobe, slot: PortraitSurface, deg: number, companion?: CompanionLight | null): Framebuffer {
  const size = Math.ceil(2 * R * 2.5) + 8
  const fb = new Framebuffer(size, size)
  const c = Math.ceil(R * 1.25)
  const light = { x: Math.cos(deg * DEG), y: Math.sin(deg * DEG) }
  const options = companion === undefined ? {} : { companion }
  globe.draw(fb, c, c, R, slot, light, 0.37 * slot.day, options)
  return fb
}

describe('companion light on the night side', () => {
  const slot = slotFor()
  const lightDeg = 180
  const companion: CompanionLight = { x: 1, y: 0, strength: CAP }

  test('changes only night pixels that face the companion, and never the far side', () => {
    const base = render(new CloseGlobe(), slot, lightDeg)
    const lit = render(new CloseGlobe(), slot, lightDeg, companion)
    const size = base.width
    const c = Math.ceil(R * 1.25)
    const L = closeLightInto({ x: 0, y: 0, z: 0 }, { x: Math.cos(lightDeg * DEG), y: Math.sin(lightDeg * DEG) }, slot.tilt, slot.orbitSeasonAt(0.37 * slot.day))
    const Cc = closeLightInto({ x: 0, y: 0, z: 0 }, { x: companion.x, y: companion.y }, slot.tilt, slot.orbitSeasonAt(0.37 * slot.day))
    let changed = 0
    let facingChanged = 0
    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const o = py * size + px
        if (base.pixels[o] === lit.pixels[o]) {
          continue
        }
        changed++
        const u = (px + 0.5 - c) / R
        const v = -(py + 0.5 - c) / R
        const z2 = 1 - u * u - v * v
        expect(z2).toBeGreaterThan(0)
        const z = Math.sqrt(z2)
        const dot = u * L.x + v * L.y + z * L.z
        const facing = u * Cc.x + v * Cc.y + z * Cc.z
        expect(dot).toBeLessThanOrEqual(0.02)
        expect(facing).toBeGreaterThanOrEqual(-0.02)
        if (facing > 0.5) {
          facingChanged++
        }
      }
    }
    expect(changed).toBeGreaterThan(0)
    expect(facingChanged).toBeGreaterThan(0)
  })

  test('no companion, or a null one, reproduces the single-star frame exactly', () => {
    const base = render(new CloseGlobe(), slot, lightDeg)
    const none = render(new CloseGlobe(), slot, lightDeg, null)
    const zero = render(new CloseGlobe(), slot, lightDeg, { x: 1, y: 0, strength: 0 })
    expect(Buffer.compare(Buffer.from(none.pixels), Buffer.from(base.pixels))).toBe(0)
    expect(Buffer.compare(Buffer.from(zero.pixels), Buffer.from(base.pixels))).toBe(0)
  })

  test('the lookup table path and the direct path agree pixel for pixel', () => {
    const lut = new CloseGlobe()
    const direct = new CloseGlobe({ lut: false })
    lut.settle(slot, R)
    direct.settle(slot, R)
    const a = render(lut, slot, lightDeg, companion)
    const b = render(direct, slot, lightDeg, companion)
    expect(Buffer.compare(Buffer.from(a.pixels), Buffer.from(b.pixels))).toBe(0)
  })

  test('changing the companion re-renders the cached sprite', () => {
    const globe = new CloseGlobe()
    globe.settle(slot, R)
    const size = Math.ceil(2 * R * 2.5) + 8
    const fb = new Framebuffer(size, size)
    const c = Math.ceil(R * 1.25)
    const light = { x: Math.cos(lightDeg * DEG), y: Math.sin(lightDeg * DEG) }
    const t = 0.37 * slot.day
    expect(globe.draw(fb, c, c, R, slot, light, t, { companion })).toBe(true)
    expect(globe.draw(fb, c, c, R, slot, light, t, { companion })).toBe(false)
    expect(globe.draw(fb, c, c, R, slot, light, t, { companion: { x: 0, y: 1, strength: CAP } })).toBe(true)
    expect(globe.draw(fb, c, c, R, slot, light, t, { companion: { x: 0, y: 1, strength: CAP / 2 } })).toBe(true)
  })
})

describe('companion plumbing', () => {
  test('a wide companion gives a unit direction and a strength, a close one a small share', () => {
    const pair = wide(300)
    const light = companionLightFor(pair, 10)
    expect(light).not.toBeNull()
    expect(Math.hypot(light?.x ?? 0, light?.y ?? 0)).toBeCloseTo(1)
    expect(light?.strength ?? 0).toBeGreaterThan(0)
    const close = companionLightFor({ ...pair, regime: 'close' }, 10)
    expect(close?.strength ?? 0).toBeGreaterThan(0)
    expect(close?.strength ?? 1).toBeLessThan(0.05)
    expect(companionLightFor(null, 10)).toBeNull()
  })

  test('a closer wide companion is brighter, and a heavier one too', () => {
    expect(companionStrength(wide(60))).toBeGreaterThan(companionStrength(wide(700)))
    expect(companionStrength(wide(300, 9))).toBeGreaterThan(companionStrength(wide(300, 3)))
  })
})
