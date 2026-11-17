import { describe, expect, test } from 'bun:test'
import { closeLightInto, CloseGlobe, ringShadowed } from '../src/render/closeGlobe'
import { globeLightInto, RING_DARK, RING_RAMP } from '../src/render/globe'
import { Framebuffer } from '../src/render/framebuffer'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { generateSurface, planetSeed, representativeTempK, samplePlanet, seasonBucket, type Surface } from '../src/surface'
import { seasonOfBucket } from '../src/surface/season'
import type { RingSpec } from '../src/surface/rings'

const STAR = 101
const TAU = 2 * Math.PI
const DEG = Math.PI / 180

function selectSlot(cls: 'temperate' | 'gas-giant', index: number): PortraitSurface {
  const seed = planetSeed(STAR, index)
  const planet = samplePlanet(cls, seed)
  planet.period = 1000
  const slot = new PortraitSurface()
  slot.select(planet, cls, STAR, index, representativeTempK(cls), 0.25)
  return slot
}

function ringedIndex(): number {
  for (let index = 0; index < 500; index++) {
    const seed = planetSeed(STAR, index)
    if (generateSurface(samplePlanet('gas-giant', seed), 'gas-giant', seed).rings != null) {
      return index
    }
  }
  return -1
}

function lightAt(deg: number): { x: number; y: number } {
  return { x: Math.cos(deg * DEG), y: Math.sin(deg * DEG) }
}

function frame(R: number): Framebuffer {
  const size = Math.ceil(2 * R * 2.5) + 8
  return new Framebuffer(size, size)
}

describe('CloseGlobe LUT path', () => {
  for (const R of [50, 100, 150]) {
    test(`matches the direct path pixel for pixel at R ${R}`, () => {
      const cases: Array<['temperate' | 'gas-giant', number]> = [
        ['temperate', 3],
        ['gas-giant', ringedIndex()],
      ]
      for (const [cls, index] of cases) {
        const slot = selectSlot(cls, index)
        const lut = new CloseGlobe()
        const direct = new CloseGlobe({ lut: false })
        lut.settle(slot, R)
        direct.settle(slot, R)
        const cx = Math.ceil(R * 1.25)
        const light = lightAt(30)
        const fbA = frame(R)
        const fbB = frame(R)
        const t1 = (0.37 * slot.day) / 1

        lut.draw(fbA, cx, cx, R, slot, light, 0)
        fbA.clear(0)
        lut.draw(fbA, cx, cx, R, slot, light, t1)
        expect(lut.stats.tableBuilds).toBe(1)

        fbB.clear(0)
        direct.draw(fbB, cx, cx, R, slot, light, t1)

        expect(Buffer.compare(Buffer.from(fbA.pixels), Buffer.from(fbB.pixels))).toBe(0)
        expect(Buffer.compare(Buffer.from(fbA.emissive.buffer), Buffer.from(fbB.emissive.buffer))).toBe(0)
        expect(fbA.pixels.some((v) => v !== 0)).toBe(true)
      }
    })
  }

  test('reuses the cached geometry while R stays the same', () => {
    const slot = selectSlot('temperate', 3)
    const globe = new CloseGlobe()
    globe.settle(slot, 100)
    const fb = frame(100)
    globe.draw(fb, 125, 125, 100, slot, lightAt(10), 0)
    globe.draw(fb, 125, 125, 100, slot, lightAt(10), 1)
    globe.draw(fb, 125, 125, 100, slot, lightAt(10), 2)
    globe.draw(fb, 125, 125, 100, slot, lightAt(10), 3)
    expect(globe.stats.tableBuilds).toBe(1)
  })
})

describe('CloseGlobe sprite cache', () => {
  test('skips the re-render when no quantised input changed', () => {
    const R = 100
    const slot = selectSlot('temperate', 3)
    const globe = new CloseGlobe()
    globe.settle(slot, R)
    const fb = frame(R)
    const cx = 125
    const day = slot.day
    const oneTexelRad = 0.2 / R

    expect(globe.draw(fb, cx, cx, R, slot, lightAt(30), 0)).toBe(true)
    expect(globe.draw(fb, cx, cx, R, slot, lightAt(30), 0)).toBe(false)
    expect(globe.draw(fb, cx, cx, R, slot, lightAt(30.4), 0)).toBe(false)
    expect(globe.draw(fb, cx, cx, R, slot, lightAt(30.4), (oneTexelRad * day) / TAU)).toBe(false)
    expect(globe.draw(fb, cx, cx, R, slot, lightAt(30.4), (1.2 / R) * (day / TAU))).toBe(true)
    expect(globe.draw(fb, cx, cx, R, slot, lightAt(34), (1.2 / R) * (day / TAU))).toBe(true)
    expect(globe.stats.renders).toBe(3)
    expect(globe.stats.blits).toBe(6)
  })

  test('re-renders when the overlay version changes', () => {
    const R = 60
    const slot = selectSlot('temperate', 2)
    const globe = new CloseGlobe()
    globe.settle(slot, R)
    const fb = frame(R)
    globe.draw(fb, 100, 100, R, slot, lightAt(0), 0)
    globe.overlayVersion += 1
    expect(globe.draw(fb, 100, 100, R, slot, lightAt(0), 0)).toBe(true)
  })

  test('blits clipped at the framebuffer edge without throwing', () => {
    const R = 40
    const slot = selectSlot('temperate', 3)
    const globe = new CloseGlobe()
    globe.settle(slot, R)
    const fb = new Framebuffer(50, 50)
    globe.draw(fb, 0, 0, R, slot, lightAt(0), 0)
    globe.draw(fb, 49, 49, R, slot, lightAt(0), 0)
    expect(fb.pixels.some((v) => v !== 0)).toBe(true)
  })
})

describe('ring front and back split', () => {
  test('rings only change pixels in their band, behind the planet only outside its disc', () => {
    const index = ringedIndex()
    const slot = selectSlot('gas-giant', index)
    const surface = slot.current as Surface
    const ring = surface.rings as RingSpec
    expect(ring).not.toBeNull()
    const R = 100
    const bare = { current: { ...surface, rings: null }, climateMap: slot.climateMap, day: slot.day, season: slot.season, tilt: slot.tilt, orbitSeasonAt: (t: number) => slot.orbitSeasonAt(t) } as unknown as PortraitSurface
    const light = lightAt(200)
    const withRing = frame(R)
    const without = frame(R)
    const cx = Math.ceil(R * 1.5)
    const withGlobe = new CloseGlobe()
    const bareGlobe = new CloseGlobe()
    withGlobe.settle(slot, R)
    bareGlobe.settle(bare, R)
    withGlobe.draw(withRing, cx, cx, R, slot, light, 0)
    bareGlobe.draw(without, cx, cx, R, bare, light, 0)

    const cosT = Math.cos(ring.tilt)
    const sinT = Math.sin(ring.tilt)
    let frontOverPlanet = 0
    let backOutside = 0
    let changed = 0
    for (let py = 0; py < withRing.height; py++) {
      for (let px = 0; px < withRing.width; px++) {
        const o = py * withRing.width + px
        if (withRing.pixels[o] === without.pixels[o]) {
          continue
        }
        changed++
        const u = (px + 0.5 - cx) / R
        const v = -(py + 0.5 - cx) / R
        const b = v / cosT
        const rho = Math.sqrt(u * u + b * b)
        const depth = b * sinT
        const screen2 = u * u + v * v
        expect(rho).toBeGreaterThanOrEqual(ring.inner - 0.05)
        expect(rho).toBeLessThanOrEqual(ring.outer + 0.05)
        if (screen2 < 1) {
          expect(depth).toBeGreaterThan(0)
          frontOverPlanet++
        } else if (depth < 0) {
          backOutside++
        }
      }
    }
    expect(changed).toBeGreaterThan(0)
    expect(frontOverPlanet).toBeGreaterThan(0)
    expect(backOutside).toBeGreaterThan(0)
  })
})

describe('ringShadowed', () => {
  test('a ring point directly behind the planet from the light is shadowed', () => {
    expect(ringShadowed(0, 0, -2, 0, 0, 1)).toBe(true)
    expect(ringShadowed(3, 0, -1, -1, 0, 0)).toBe(false)
    expect(ringShadowed(3, 0, 0, -1, 0, 0)).toBe(true)
  })

  test('a point beside the planet or on the sunward side is not shadowed', () => {
    expect(ringShadowed(1.5, 0, -2, 0, 0, 1)).toBe(false)
    expect(ringShadowed(0, 0, 2, 0, 0, 1)).toBe(false)
    expect(ringShadowed(2, 0, 0, 0, 0, 1)).toBe(false)
    expect(ringShadowed(3, 2, 0, -1, 0, 0)).toBe(false)
  })
})

describe('shading inputs', () => {
  test('season lights from the continuous orbit season, not the climate bucket', () => {
    const tilt = 0.6
    const season = 0.06
    const out = { x: 0, y: 0, z: 0 }
    const continuous = closeLightInto(out, lightAt(30), tilt, season)
    const snapped = closeLightInto({ x: 0, y: 0, z: 0 }, lightAt(30), tilt, seasonOfBucket(seasonBucket(season)))
    expect(Math.abs(continuous.y - snapped.y)).toBeGreaterThan(1e-3)
    const direct = globeLightInto({ x: 0, y: 0, z: 0 }, lightAt(30), 0.41, tilt, season)
    expect(continuous.y).toBeCloseTo(direct.y, 12)
    expect(continuous.z).toBeCloseTo(direct.z, 12)
  })

  test('the planet shadow darkens the back ring on the side away from the light', () => {
    const index = ringedIndex()
    const slot = selectSlot('gas-giant', index)
    const surface = slot.current as Surface
    const ring = surface.rings as RingSpec
    const R = 100
    const globe = new CloseGlobe()
    globe.settle(slot, R)
    const cx = Math.ceil(R * 1.5)
    const fb = frame(R)
    globe.draw(fb, cx, cx, R, slot, lightAt(180), 0)
    const cosT = Math.cos(ring.tilt)
    const sinT = Math.sin(ring.tilt)
    let shadowed = 0
    let lit = 0
    let shadowedSum = 0
    for (let py = 0; py < fb.height; py++) {
      for (let px = 0; px < fb.width; px++) {
        const u = (px + 0.5 - cx) / R
        const v = -(py + 0.5 - cx) / R
        const b = v / cosT
        const rho = Math.sqrt(u * u + b * b)
        const depth = b * sinT
        if (u * u + v * v < 1 || depth >= 0 || rho < ring.inner || rho > ring.outer) {
          continue
        }
        const colour = fb.pixels[py * fb.width + px]
        if (colour === RING_DARK) {
          shadowed++
          shadowedSum += u
        } else if (RING_RAMP.includes(colour as (typeof RING_RAMP)[number])) {
          lit++
        }
      }
    }
    expect(shadowed).toBeGreaterThan(0)
    expect(lit).toBeGreaterThan(0)
    expect(shadowedSum / shadowed).toBeGreaterThan(0)
  })
})

describe('ring occlusion against the planet disc', () => {
  const R = 100
  const cx = 150
  const RING_PALETTE: number[] = [...RING_RAMP, RING_DARK]

  function bareSlot(slot: PortraitSurface): PortraitSurface {
    return { current: { ...(slot.current as Surface), rings: null }, climateMap: slot.climateMap, day: slot.day, season: slot.season, tilt: slot.tilt, orbitSeasonAt: (t: number) => slot.orbitSeasonAt(t) } as unknown as PortraitSurface
  }

  for (const [label, index] of [
    ['open ring', ringedIndex()],
    ['steep ring', 6],
  ] as const) {
    test(`far half hidden under the disc, near half drawn over it, gaps transparent (${label})`, () => {
      const slot = selectSlot('gas-giant', index)
      const ring = (slot.current as Surface).rings as RingSpec
      expect(ring).not.toBeNull()
      const bare = bareSlot(slot)
      const withRing = frame(R)
      const without = frame(R)
      const withGlobe = new CloseGlobe()
      const bareGlobe = new CloseGlobe()
      withGlobe.settle(slot, R)
      bareGlobe.settle(bare, R)
      withGlobe.draw(withRing, cx, cx, R, slot, lightAt(200), 0)
      bareGlobe.draw(without, cx, cx, R, bare, lightAt(200), 0)

      const cosT = Math.cos(ring.tilt)
      const sinT = Math.sin(ring.tilt)
      const width = withRing.width
      const pixelAt = (u: number, v: number): number => Math.floor(cx - v * R) * width + Math.floor(cx + u * R)

      const farRho = ring.inner + 0.03
      const farV = -farRho * cosT
      expect(farV * farV < 1).toBe(true)
      expect(withRing.pixels[pixelAt(0, farV)]).toBe(without.pixels[pixelAt(0, farV)])

      let frontPainted = 0
      for (let py = 0; py < withRing.height; py++) {
        for (let px = 0; px < width; px++) {
          const o = py * width + px
          const u = (px + 0.5 - cx) / R
          const v = -(py + 0.5 - cx) / R
          const b = v / cosT
          const rho = Math.sqrt(u * u + b * b)
          const depth = b * sinT
          const inDisc = u * u + v * v < 1
          if (!inDisc || rho < ring.inner || rho > ring.outer) {
            continue
          }
          const inGap = rho > ring.gapInner + 0.01 && rho < ring.gapOuter - 0.01
          if (depth < 0 || inGap) {
            expect(withRing.pixels[o]).toBe(without.pixels[o])
            continue
          }
          if (withRing.pixels[o] !== without.pixels[o]) {
            frontPainted++
            expect(RING_PALETTE.includes(withRing.pixels[o])).toBe(true)
          }
        }
      }
      expect(frontPainted).toBeGreaterThan(0)
    })
  }
})
