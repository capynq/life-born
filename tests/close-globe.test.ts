import { describe, expect, test } from 'bun:test'
import { closeLightInto, CloseGlobe, type CloseDrawOptions } from '../src/render/closeGlobe'
import { ringShade } from '../src/render/closeGlobeRing'
import { ringLookOf } from '../src/render/ringLook'
import { RING_SHADOW } from '../src/render/ring.constants'
import { globeLightInto } from '../src/render/globe'
import { Framebuffer } from '../src/render/framebuffer'
import { PortraitSurface } from '../src/render/surfaceSlot'
import { generateSurface, planetSeed, representativeTempK, samplePlanet, seasonBucket, type Surface } from '../src/surface'
import { seasonOfBucket } from '../src/surface/season'
import type { RingSpec } from '../src/surface/rings'
import { bodyKey, SurfaceState } from '../src/surface/overlay'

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

function inksOf(ring: RingSpec): number[] {
  const { ink, dark } = ringLookOf(ring)
  return [...new Set([...ink, ...dark])]
}

function lightAt(deg: number): { x: number; y: number } {
  return { x: Math.cos(deg * DEG), y: Math.sin(deg * DEG) }
}

function frame(R: number): Framebuffer {
  const size = Math.ceil(2 * R * 2.5) + 8
  return new Framebuffer(size, size)
}

describe('CloseGlobe lut path', () => {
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
    let shadowOnPlanet = 0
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
        if (screen2 < 1 && (rho < ring.inner - 0.05 || rho > ring.outer + 0.05)) {
          shadowOnPlanet++
          continue
        }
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
    expect(shadowOnPlanet).toBeGreaterThanOrEqual(0)
  })
})

describe('ringShade', () => {
  test('a ring point directly behind the planet from the light is shadowed', () => {
    expect(ringShade(0, 0, -2, 0, 0, 1)).toBeGreaterThan(0)
    expect(ringShade(3, 0, -1, -1, 0, 0)).toBeLessThanOrEqual(0)
    expect(ringShade(3, 0, 0, -1, 0, 0)).toBeGreaterThan(0)
  })

  test('a point beside the planet or on the sunward side is not shadowed', () => {
    expect(ringShade(1.5, 0, -2, 0, 0, 1)).toBeLessThanOrEqual(0)
    expect(ringShade(0, 0, 2, 0, 0, 1)).toBeLessThanOrEqual(0)
    expect(ringShade(2, 0, 0, 0, 0, 1)).toBeLessThanOrEqual(0)
    expect(ringShade(3, 2, 0, -1, 0, 0)).toBeLessThanOrEqual(0)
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
        if (colour === RING_SHADOW) {
          shadowed++
          shadowedSum += u
        } else if (inksOf(ring).includes(colour)) {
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
            expect([...inksOf(ring), RING_SHADOW]).toContain(withRing.pixels[o])
          }
        }
      }
      expect(frontPainted).toBeGreaterThan(0)
    })
  }
})

type GoldenCase = [cls: 'temperate' | 'gas-giant', index: number | 'RINGED', R: number, deg: number, frac: number, digest: string]

const GOLDEN_HEAD: GoldenCase[] = [
  ['temperate', 3, 30, 30, 0.37, 'b7c41916c4a749f2315b98733a79d07390d81084ded5936648b5b530bd81a064'],
  ['temperate', 2, 30, 200, 0.81, '3a0a9587965d7cf0f8e197c20ca9dd1add537b137f0b3c74fc755881286ba0fb'],
  ['gas-giant', 'RINGED', 30, 115, 0.2, '035aac25c422d889867fd93b5ad1d83fe0b9d31950afbb29c304aa7de4ece911'],
  ['temperate', 3, 60, 30, 0.37, '8083f92b06a5f5c3c5d7a6d9c25da928f4dda20bfaa707c8204acf6bc0ce6f30'],
  ['temperate', 2, 60, 200, 0.81, '340529d02337a70709a447bb15842c2fce60ebb8b38ae15ff17e1005219501da'],
  ['gas-giant', 'RINGED', 60, 115, 0.2, 'b3bb4a8642daaa9284e2b3e53ba9c86cdfe3c915164402cd89a8dd734c3a870d'],
  ['temperate', 3, 100, 30, 0.37, '44d7f753a6ee972dfd83567d9a09049d3996a414c7ce82f781c0d2a89ea2d8c1'],
  ['temperate', 2, 100, 200, 0.81, '8289e751104cb647cbebd791ba4b71ddc11031277542b37fd880db10250c34f0'],
  ['gas-giant', 'RINGED', 100, 115, 0.2, 'f9a7c506b4850d2b77346351105ff8fbc17f06c2299753328ac5e09e9daa41db'],
  ['temperate', 3, 150, 30, 0.37, 'd29d860e21b5fb64155b36e4a23585ca4d9878856976cf4c5f87391e6412cb88'],
  ['temperate', 2, 150, 200, 0.81, 'a5b8476485f97e73a14a62e11fdc3b133d8b8bbcdf9ab0ec72d510a29703c74c'],
  ['gas-giant', 'RINGED', 150, 115, 0.2, '1bcbdbad6c63c6288c141a04a938d9edbaf07d790b6cf960bddbe8d8565c7386'],
  ['temperate', 3, 200, 30, 0.37, 'df1f3569fc6fd06f2fade0afc39e08e6e42ca0a4973eb0f1d0dc568fcce7ddc1'],
  ['temperate', 2, 200, 200, 0.81, 'a47c1eeb16b37889f8656265394c07b139ad2a4ca11866d9acec7629ccd23e07'],
  ['gas-giant', 'RINGED', 200, 115, 0.2, '1bdf55894d033b04a7146e54c7983c2aa19dff71d0c3ecfe3a392203b94a4064'],
  ['temperate', 3, 100, 0, 0, '0219c5aac9ab6640754d0c0f5b357d38b1dc0d90a8c700a5f0e89563eb88b292'],
  ['temperate', 3, 100, 0, 1.5, 'd3afca9eeee79d166cb227560f62ff654f0a8145b0072f5eb0750c5160981203'],
  ['temperate', 2, 40, 90, 0.5, 'fc1e48b047365f014dbcaf8be7d880eabd184745d4590ce4592975fff5b34cc5'],
  ['gas-giant', 'RINGED', 120, 250, 0.66, '92d6c7e986f4438b52ecf19dc8a2776007f07f74233a68b160136ba1c5928c09'],
  ['temperate', 3, 80, 330, 2.25, '9a9a71661d9ae770e64e22663defab9cd7bbb1b493610b89dc631db387457ee7'],
]

function digestFrames(cls: 'temperate' | 'gas-giant', index: number, R: number, deg: number, frac: number, options: CloseDrawOptions = {}): string {
  const slot = selectSlot(cls, index)
  const globe = new CloseGlobe()
  globe.settle(slot, R, options)
  const size = Math.ceil(R * 2.5) + 8
  const fb = new Framebuffer(size, size)
  const c = size / 2
  const light = lightAt(deg)
  globe.draw(fb, c, c, R, slot, light, frac * slot.day, options)
  globe.draw(fb, c, c, R, slot, light, frac * slot.day + 0.4 * slot.day, options)
  const hasher = new Bun.CryptoHasher('sha256')
  hasher.update(fb.pixels)
  hasher.update(new Uint8Array(fb.emissive.buffer))
  return hasher.digest('hex')
}

describe('CloseGlobe without overlays matches the committed renderer', () => {
  for (const [cls, index, R, deg, frac, digest] of GOLDEN_HEAD) {
    const resolved = index === 'RINGED' ? ringedIndex() : index
    test(`${cls} ${resolved} R ${R} light ${deg} t ${frac}`, () => {
      expect(digestFrames(cls, resolved, R, deg, frac)).toBe(digest)
    })
  }

  test('an empty overlay is the same as no overlay', () => {
    const state = new SurfaceState()
    const key = bodyKey(1, 3)
    for (const [cls, index, R, deg, frac, digest] of GOLDEN_HEAD.slice(0, 6)) {
      const resolved = index === 'RINGED' ? ringedIndex() : index
      expect(digestFrames(cls, resolved, R, deg, frac, { overlay: state.overlay(key) })).toBe(digest)
    }
  })
})

describe('CloseGlobe view longitude', () => {
  test('zero is the default, and a full turn is identical to zero', () => {
    const slot = selectSlot('temperate', 3)
    const R = 100
    const size = 260
    const light = lightAt(30)
    const render = (viewLon?: number): Framebuffer => {
      const globe = new CloseGlobe()
      globe.settle(slot, R)
      const fb = new Framebuffer(size, size)
      globe.draw(fb, 130, 130, R, slot, light, 0.37 * slot.day, viewLon === undefined ? {} : { viewLon })
      return fb
    }
    const base = render()
    const zero = render(0)
    const full = render(TAU)
    expect(Buffer.compare(Buffer.from(zero.pixels), Buffer.from(base.pixels))).toBe(0)
    expect(Buffer.compare(Buffer.from(zero.emissive.buffer), Buffer.from(base.emissive.buffer))).toBe(0)
    expect(Buffer.compare(Buffer.from(full.pixels), Buffer.from(base.pixels))).toBe(0)
    expect(Buffer.compare(Buffer.from(full.emissive.buffer), Buffer.from(base.emissive.buffer))).toBe(0)
    const turned = render(Math.PI / 2)
    expect(Buffer.compare(Buffer.from(turned.pixels), Buffer.from(base.pixels))).not.toBe(0)
  })

  test('a turn of the view moves the surface and keeps the sprite cache keyed on it', () => {
    const slot = selectSlot('temperate', 3)
    const R = 100
    const globe = new CloseGlobe()
    globe.settle(slot, R)
    const fb = frame(R)
    expect(globe.draw(fb, 125, 125, R, slot, lightAt(30), 0, { viewLon: 0.5 })).toBe(true)
    expect(globe.draw(fb, 125, 125, R, slot, lightAt(30), 0, { viewLon: 0.5 })).toBe(false)
    expect(globe.draw(fb, 125, 125, R, slot, lightAt(30), 0, { viewLon: 0.7 })).toBe(true)
  })
})

describe('cloud toggle', () => {
  test('clouds on is the default and clouds off draws a different frame', () => {
    const on = digestFrames('temperate', 3, 30, 30, 0.37, { clouds: true })
    expect(on).toBe(GOLDEN_HEAD[0][5])
    expect(digestFrames('temperate', 3, 30, 30, 0.37, { clouds: false })).not.toBe(on)
  })
})
