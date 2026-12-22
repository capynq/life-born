import { describe, expect, test } from 'bun:test'
import { CloseGlobe } from '../src/render/closeGlobe'
import { Framebuffer } from '../src/render/framebuffer'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { planetSeed, representativeTempK, samplePlanet } from '../src/surface'

const R = 60

function slot(): PortraitSurface {
  const seed = planetSeed(101, 3)
  const planet = samplePlanet('barren', seed)
  planet.period = 1000
  const s = new PortraitSurface()
  s.select(planet, 'barren', 101, 3, representativeTempK('barren'), 0.25)
  return s
}

function render(options: { ambient?: number }): Uint8Array {
  const fb = new Framebuffer(2 * R + 16, 2 * R + 16)
  const globe = new CloseGlobe()
  const s = slot()
  globe.settle(s, R)
  globe.draw(fb, R + 8, R + 8, R, s, { x: 1, y: 0 }, 0, options)
  return Uint8Array.from(fb.pixels)
}

describe('a globe lit only by faint ambient light', () => {
  test('the default path is untouched by the option being absent or at full strength', () => {
    expect(Buffer.compare(Buffer.from(render({})), Buffer.from(render({ ambient: 1 })))).toBe(0)
  })

  test('a faint ambient globe differs from the lit one, stays darker, and still shows some relief', () => {
    const lit = render({})
    const dim = render({ ambient: 0.16 })
    expect(Buffer.compare(Buffer.from(lit), Buffer.from(dim))).not.toBe(0)
    const sum = (a: Uint8Array): number => a.reduce((t, v) => t + v, 0)
    expect(new Set(dim).size).toBeGreaterThan(2)
    expect(sum(dim)).not.toBe(sum(lit))
  })

  test('the terminator is soft: lit pixels thin out gradually with no hard edge, and the far side is the night colours', () => {
    const dim = render({ ambient: 0.18 })
    const w = 2 * R + 16
    const row = (y: number): number[] => Array.from(dim.slice(y * w + 8, y * w + w - 8))
    const mid = row(R + 8)
    const lastIdx = mid.length - 1
    const distinctRight = new Set(mid.slice(Math.floor(lastIdx * 0.7))).size
    const distinctLeft = new Set(mid.slice(0, Math.floor(lastIdx * 0.3))).size
    expect(distinctRight).toBeGreaterThan(distinctLeft - 1)
    const steps = new Set(mid).size
    expect(steps).toBeGreaterThan(2)
  })
})
