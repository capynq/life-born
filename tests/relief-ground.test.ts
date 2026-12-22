import { afterEach, describe, expect, test } from 'bun:test'
import { bakeSlice, clearGrounds, GROUND_WIDTHS, groundBakeOf, groundKindOf, readyGround, wholeGround } from '../src/render/relief/groundBake'
import { bakeWithin, groundWidthFor } from '../src/render/relief/bakeBudget'
import { DISSOLVE_STEPS, GroundView } from '../src/render/relief/groundView'
import { blankGrid, FEATURE, FEATURE_MASK } from '../src/render/relief/groundGrid'
import { WeighedStore } from '../src/render/relief/lru'
import { reliefLookOf } from '../src/render/relief/reliefLook'
import { cracksOf, stampCracks } from '../src/render/relief/shellCracks'
import { generateSurface, moonSurface, planetSeed, samplePlanet, type Surface } from '../src/surface'
import type { MoonSpec, PlanetClass } from '../src/systems/types'

const CLASSES: PlanetClass[] = ['barren', 'desert', 'lava', 'frozen', 'icy-ocean', 'ocean', 'temperate', 'super-earth']

function surfaceOf(cls: PlanetClass, index = 3): Surface {
  const seed = planetSeed(101, index)
  return generateSurface(samplePlanet(cls, seed), cls, seed)
}

function digest(a: Int32Array): string {
  return new Bun.CryptoHasher('sha256').update(a).digest('hex')
}

function slopeOf(texel: number): [number, number] {
  return [(texel << 16) >> 24, (texel << 8) >> 24]
}

afterEach(clearGrounds)

describe('the ground of a solid world', () => {
  for (const cls of CLASSES) {
    test(`${cls}: the same seed makes the same ground, another seed another`, () => {
      const first = digest(wholeGround(surfaceOf(cls), 256).texels)
      clearGrounds()
      expect(digest(wholeGround(surfaceOf(cls), 256).texels)).toBe(first)
      expect(digest(wholeGround(surfaceOf(cls, 4), 256).texels)).not.toBe(first)
    })
  }

  test('slices with other worlds baked in between add up to the same ground as one run', () => {
    const a = surfaceOf('desert')
    const b = surfaceOf('lava')
    const wholeA = digest(wholeGround(a, 512).texels)
    const wholeB = digest(wholeGround(b, 512).texels)
    clearGrounds()
    let more = true
    while (more) {
      const nextA = bakeSlice(a, 512)
      const nextB = bakeSlice(b, 512)
      more = nextA || nextB
    }
    expect(digest(readyGround(a, 512)?.texels ?? new Int32Array(0))).toBe(wholeA)
    expect(digest(readyGround(b, 512)?.texels ?? new Int32Array(0))).toBe(wholeB)
  })

  test('a level is the same whether the finer ones were made before or after it', () => {
    const s = surfaceOf('barren')
    const alone = digest(wholeGround(s, 128).texels)
    clearGrounds()
    wholeGround(s, 1024)
    expect(digest(readyGround(s, 128)?.texels ?? new Int32Array(0))).toBe(alone)
  })

  test('a finer level keeps the shape of the coarser one', () => {
    for (const cls of ['barren', 'desert', 'frozen', 'temperate'] as const) {
      const s = surfaceOf(cls)
      const fine = wholeGround(s, 512).texels
      const coarse = wholeGround(s, 256).texels
      let ab = 0
      let aa = 0
      let bb = 0
      for (let y = 16; y < 112; y++) {
        for (let x = 0; x < 256; x++) {
          const [east] = slopeOf(coarse[y * 256 + x])
          let sum = 0
          for (const o of [0, 1, 512, 513]) {
            sum += slopeOf(fine[2 * y * 512 + 2 * x + o])[0] / 4
          }
          ab += east * sum
          aa += east * east
          bb += sum * sum
        }
      }
      expect(ab / Math.sqrt(aa * bb)).toBeGreaterThan(0.75)
    }
  })

  test('each kind of world has its own marks', () => {
    const seen = (s: Surface): Set<number> => new Set(Array.from(wholeGround(s, 512).texels, (t) => t & FEATURE_MASK))
    const over = (cls: PlanetClass): Set<number> => new Set([3, 4, 5, 6].flatMap((k) => [...seen(surfaceOf(cls, k))]))
    expect(over('barren').has(FEATURE.mare)).toBe(true)
    expect(over('barren').has(FEATURE.ray)).toBe(true)
    expect(over('lava').has(FEATURE.melt)).toBe(true)
    expect(over('lava').has(FEATURE.bright)).toBe(true)
    expect(over('frozen').has(FEATURE.crevasse)).toBe(true)
    expect(over('icy-ocean').has(FEATURE.linea)).toBe(true)
    expect(over('desert').has(FEATURE.canyon)).toBe(true)
    expect(over('temperate').has(FEATURE.peak)).toBe(true)
  })

  test('the cracks of an ice shell are few: some shells are nearly clean and none is a net', () => {
    const share = (s: Surface, features: readonly number[]): number => {
      const { texels, width } = wholeGround(s, 256)
      let on = 0
      let sum = 0
      texels.forEach((t, i) => {
        const area = Math.sin(((Math.floor(i / width) + 0.5) / (width / 2)) * Math.PI)
        sum += area
        on += features.includes(t & FEATURE_MASK) ? area : 0
      })
      return on / sum
    }
    const shells = Array.from({ length: 16 }, (_, k) => surfaceOf('icy-ocean', k + 1))
    const all = shells.map((s) => share(s, [FEATURE.linea, FEATURE.stain, FEATURE.seam])).sort((x, y) => x - y)
    expect(all[0]).toBeGreaterThan(0)
    expect(all[2]).toBeLessThan(0.025)
    expect(all[15]).toBeLessThan(0.08)
    expect(all[15]).toBeGreaterThan(2.5 * all[0])
    for (const s of shells) {
      expect(share(s, [FEATURE.linea])).toBeLessThan(0.05)
    }
  })

  test('a crack keeps its place from level to level', () => {
    const [crack] = cracksOf(planetSeed(101, 1))
    for (const width of [128, 512]) {
      const g = blankGrid(width)
      for (const _ of stampCracks(g, [crack])) {
        continue
      }
      let mid = 0
      for (let o = 0; o < crack.points.length; o += 5) {
        mid = crack.points[o + 4] > crack.points[mid + 4] ? o : mid
      }
      const [x, y, z] = crack.points.subarray(mid, mid + 3)
      const row = Math.floor(((Math.PI / 2 - Math.asin(y)) / Math.PI) * g.height)
      const col = Math.floor(((Math.atan2(z, x) + Math.PI) / (2 * Math.PI)) * width) % width
      expect([width, g.feature[row * width + col]]).toEqual([width, FEATURE.linea])
    }
  })

  test('the lit crack net of a lava world never covers it, at any level', () => {
    for (const width of GROUND_WIDTHS) {
      const { texels } = wholeGround(surfaceOf('lava'), width)
      const hot = texels.filter((t) => (t & FEATURE_MASK) === FEATURE.bright || (t & FEATURE_MASK) === FEATURE.melt).length
      expect(hot / texels.length).toBeGreaterThan(0.01)
      expect(hot / texels.length).toBeLessThan(0.6)
    }
  })

  test('moons use the same grounds by their own kind', () => {
    const moon = { xm: 40 } as MoonSpec
    expect(groundKindOf(moonSurface(moon, 'gas-giant', 77, 2))).toBe('frozen')
    expect(groundKindOf(moonSurface(moon, 'temperate', 77, 2))).toBe('rock')
  })

  test('the ground does not touch the surface it is made from', () => {
    const s = surfaceOf('barren')
    const before = [Float32Array.from(s.height), Uint8Array.from(s.terrain)]
    wholeGround(s, 512)
    expect(s.height).toEqual(before[0] as Float32Array)
    expect(s.terrain).toEqual(before[1] as Uint8Array)
  })
})

describe('the ground a globe shows', () => {
  test('starts at a coarse level and sharpens over draws to the one its size reads', () => {
    const surface = surfaceOf('barren')
    const look = reliefLookOf(surface, undefined)
    const view = new GroundView()
    view.update(look, 200, false)
    expect(view.shown[0].width).toBe(GROUND_WIDTHS[1])
    while (bakeSlice(surface, 1024)) {
      continue
    }
    const shares: number[] = []
    for (let k = 0; k < DISSOLVE_STEPS + 1; k++) {
      view.update(look, 200, true)
      shares.push(view.before === null ? 1 : view.share)
    }
    expect(view.shown[0].width).toBe(1024)
    expect(view.pending).toBe(false)
    expect(shares).toEqual([...shares].sort((a, b) => a - b))
    expect(shares[0]).toBeLessThan(0.2)
  })

  test('settled, it stays still: the stamp a sprite is cached by does not move', () => {
    const look = reliefLookOf(surfaceOf('desert'), undefined)
    const view = new GroundView()
    view.settle(look, 100)
    const { stamp } = view
    for (let k = 0; k < 5; k++) {
      view.update(look, 100, true)
    }
    expect(view.stamp).toBe(stamp)
  })

  test('a texel is never much smaller than a pixel', () => {
    for (let R = 8; R <= 240; R++) {
      const width = groundWidthFor(R)
      expect(width === GROUND_WIDTHS[0] || (2 * Math.PI * R) / width > 0.75).toBe(true)
    }
  })

  test('one turn of work stays inside the shared budget', () => {
    const surface = surfaceOf('desert')
    wholeGround(surfaceOf('desert', 9), 1024)
    const times: number[] = []
    for (let k = 0; k < 40; k++) {
      const t0 = performance.now()
      while (performance.now() - t0 < 9) {
        continue
      }
      const t1 = performance.now()
      bakeWithin(groundBakeOf(surface), 1024)
      bakeWithin(groundBakeOf(surface), 1024)
      times.push(performance.now() - t1)
    }
    times.sort((a, b) => a - b)
    expect(times[times.length >> 1]).toBeLessThan(2)
  })
})

describe('the store of grounds', () => {
  test('lets the least used go when it weighs too much', () => {
    const store = new WeighedStore<string>(10)
    store.set('a', 'A', 4)
    store.set('b', 'B', 4)
    store.get('a')
    store.set('c', 'C', 4)
    expect([store.get('a'), store.get('b'), store.get('c')]).toEqual(['A', undefined, 'C'])
  })
})
