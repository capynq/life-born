import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import type { GalaxySource } from '../src/galaxies/cluster'
import { classify, kinematicsOf, morphLabel, settleMorph, shapeOf, type Kinematics, type MorphTrack } from '../src/galaxies/morphology'
import { galaxyCardLines } from '../src/ui/describe'

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function gaussian(rand: () => number): number {
  return Math.sqrt(-2 * Math.log(Math.max(1e-12, rand()))) * Math.cos(2 * Math.PI * rand())
}

interface Star {
  x: number
  y: number
  vx: number
  vy: number
  kind?: number
}

function sourceOf(stars: readonly Star[], extra: Partial<GalaxySource> = {}): GalaxySource {
  const n = stars.length
  const source = {
    count: n,
    id: new Uint32Array(n),
    kind: new Uint8Array(n),
    x: new Float64Array(n),
    y: new Float64Array(n),
    vx: new Float32Array(n),
    vy: new Float32Array(n),
    mass: new Float32Array(n),
    age: new Float32Array(n),
  }
  stars.forEach((s, i) => {
    source.id[i] = i + 1
    source.kind[i] = s.kind ?? Kind.Star
    source.x[i] = s.x
    source.y[i] = s.y
    source.vx[i] = s.vx
    source.vy[i] = s.vy
    source.mass[i] = 3
    source.age[i] = 1
  })
  return { ...source, ...extra }
}

const R50 = 100
const SPEED = 10
const SCALE = R50 / 1.68

/* An exponential, flat-rotation disc of n stars (half of them inside r50) whose density is 1 + 2 amp cos(m theta + p ln(r / r50)) on top of an optional bar; spin +1 turns counter-clockwise, and p > 0 then trails. */
function disc(seed: number, n: number, opts: { m?: number; amp?: number; p?: number; spin?: number; dispersion?: number; bar?: number; centre?: [number, number] } = {}): Star[] {
  const rand = mulberry32(seed)
  const { m = 2, amp = 0, p = 0, spin = 1, dispersion = 0.1, bar = 0, centre = [0, 0] } = opts
  const out: Star[] = []
  while (out.length < n) {
    const r = -SCALE * Math.log(Math.max(1e-9, rand()))
    if (r > 2.5 * R50) {
      continue
    }
    const th = 2 * Math.PI * rand()
    const u = Math.log(Math.max(1e-6, r) / R50)
    const arms = r > 0.2 * R50 ? 2 * amp * Math.cos(m * th + p * u) : 0
    const barTerm = r < R50 ? 2 * bar * Math.cos(2 * th) : 0
    const density = 1 + arms + barTerm
    if (rand() * (1 + 2 * amp + 2 * bar) > density) {
      continue
    }
    const x = r * Math.cos(th)
    const y = r * Math.sin(th)
    const v = SPEED * Math.min(1, r / 20)
    out.push({
      x: centre[0] + x,
      y: centre[1] + y,
      vx: spin * (-y / Math.max(r, 1e-6)) * v + dispersion * SPEED * gaussian(rand),
      vy: spin * (x / Math.max(r, 1e-6)) * v + dispersion * SPEED * gaussian(rand),
    })
  }
  return out
}

function shape(stars: readonly Star[], extra: Partial<GalaxySource> = {}): ReturnType<typeof shapeOf> {
  const source = sourceOf(stars, extra)
  const members = stars.map((_, i) => i)
  return shapeOf(source, members, 0, 0)
}

describe('galaxy type from kinematics', () => {
  test('a cold, featureless rotating disc reads as DISC, never as arms, over many draws', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = shape(disc(seed, 200))
      expect(s.vOverSigma).toBeGreaterThan(1)
      expect(s.oneWay).toBeGreaterThan(0.8)
      expect(s.morph).toBe('DISC')
    }
  })

  test('a trailing two-armed pattern reads as SPIRAL in either spin sense', () => {
    for (const spin of [1, -1]) {
      const s = shape(disc(3, 400, { amp: 0.45, p: 4 * spin, spin }))
      expect(s.spiral).toBeGreaterThan(0.15)
      expect(s.morph).toBe('SPIRAL')
    }
  })

  test('the same arms leading the spin are not a spiral', () => {
    const s = shape(disc(3, 400, { amp: 0.45, p: -4 }))
    expect(s.spiral).toBeLessThan(0.1)
    expect(s.morph).toBe('DISC')
  })

  test('an inner bar is measured, and a bar without arms stays a DISC', () => {
    const plain = shape(disc(5, 800, { bar: 0.4 }))
    expect(plain.bar).toBeGreaterThan(0.2)
    expect(plain.morph).toBe('DISC')
    expect(shape(disc(5, 800)).bar).toBeLessThan(0.1)
  })

  test('a bar plus arms is a BARRED SPIRAL', () => {
    const k: Kinematics = { vOverSigma: 1.5, oneWay: 0.9, axisRatio: 0.8, bar: 0.3, spiral: 0.2, barNoise: 0.06, spiralNoise: 0.05 }
    expect(classify(k)).toBe('BARRED SPIRAL')
    expect(classify({ ...k, bar: 0.1 })).toBe('SPIRAL')
    expect(classify({ ...k, spiral: 0.05 })).toBe('DISC')
    expect(classify({ ...k, bar: 0.17 }, 'BARRED SPIRAL')).toBe('BARRED SPIRAL')
  })

  test('a compact satellite beside a disc is not a bar', () => {
    const rand = mulberry32(9)
    const stars = disc(7, 200)
    for (let k = 0; k < 40; k++) {
      stars.push({ x: 70 + 4 * gaussian(rand), y: 4 * gaussian(rand), vx: 0, vy: SPEED * 0.9 })
    }
    expect(shape(stars).bar).toBe(0)
  })

  test('a hot, non-rotating blob reads as ELLIPTICAL', () => {
    const s = shape(disc(11, 300, { spin: 0, dispersion: 1 }))
    expect(s.vOverSigma).toBeLessThan(0.5)
    expect(s.morph).toBe('ELLIPTICAL')
  })

  test('the disc is measured about its stars, not a heavy offset member', () => {
    const stars = disc(13, 200)
    stars.push({ x: 150, y: 0, vx: 0, vy: 0, kind: Kind.BlackHole })
    const source = sourceOf(stars)
    ;(source.mass as Float32Array)[stars.length - 1] = 2000
    const k = kinematicsOf(source, stars.map((_, i) => i), 150, 0)
    expect(k.vOverSigma).toBeGreaterThan(1)
  })

  test('in the expanding box the Hubble flow is added back to peculiar velocities', () => {
    const H = 0.02
    const stars = disc(15, 200).map((s) => ({ ...s, vx: s.vx - H * s.x, vy: s.vy - H * s.y }))
    const withFlow = kinematicsOf(sourceOf(stars, { hubble: H, period: 1e6 }), stars.map((_, i) => i), 0, 0)
    const without = kinematicsOf(sourceOf(stars), stars.map((_, i) => i), 0, 0)
    expect(withFlow.vOverSigma).toBeGreaterThan(1)
    expect(without.vOverSigma).toBeLessThan(withFlow.vOverSigma)
  })

  test('a disc near the box seam measures the same as one in the middle', () => {
    const period = 4000
    const middle = disc(17, 200)
    const seam = middle.map((s) => ({ ...s, x: (s.x + period - 20) % period }))
    const a = kinematicsOf(sourceOf(middle, { period }), middle.map((_, i) => i), 0, 0)
    const b = kinematicsOf(sourceOf(seam, { period }), seam.map((_, i) => i), period - 20, 0)
    expect(b.vOverSigma).toBeCloseTo(a.vOverSigma, 6)
    expect(b.spiral).toBeCloseTo(a.spiral, 6)
  })
})

describe('galaxy type hysteresis', () => {
  const base: Kinematics = { vOverSigma: 0.9, oneWay: 0.78, axisRatio: 1, bar: 0, spiral: 0, barNoise: 0.1, spiralNoise: 0.05 }

  test('a disc stays a disc down to 0.85 and 75%, but a new one needs 1 and 80%', () => {
    expect(classify(base)).toBe('ELLIPTICAL')
    expect(classify(base, 'DISC')).toBe('DISC')
    expect(classify(base, 'SPIRAL')).toBe('DISC')
    expect(classify({ ...base, vOverSigma: 0.8 }, 'DISC')).toBe('ELLIPTICAL')
  })

  test('arms appear above the enter gate and fade only below the keep gate', () => {
    const disc: Kinematics = { ...base, vOverSigma: 1.2, oneWay: 0.9 }
    expect(classify({ ...disc, spiral: 0.13 }, 'DISC')).toBe('DISC')
    expect(classify({ ...disc, spiral: 0.16 }, 'DISC')).toBe('SPIRAL')
    expect(classify({ ...disc, spiral: 0.11 }, 'SPIRAL')).toBe('SPIRAL')
    expect(classify({ ...disc, spiral: 0.09 }, 'SPIRAL')).toBe('DISC')
  })

  test('arms in a sparse galaxy must also clear the shot noise', () => {
    const sparse: Kinematics = { ...base, vOverSigma: 1.2, oneWay: 0.9, spiralNoise: 0.1 }
    expect(classify({ ...sparse, spiral: 0.2 }, 'DISC')).toBe('DISC')
    expect(classify({ ...sparse, spiral: 0.26 }, 'DISC')).toBe('SPIRAL')
  })

  test('a single noisy reading does not flip the settled label', () => {
    let track: MorphTrack | undefined = { morph: 'DISC', pending: 'DISC', wins: 0 }
    for (const seen of ['SPIRAL', 'DISC', 'SPIRAL', 'DISC'] as const) {
      track = settleMorph(track, seen)
    }
    expect(track.morph).toBe('DISC')
  })

  test('labels and card glosses read naturally', () => {
    expect(morphLabel('BARRED SPIRAL', 'GIANT')).toBe('GIANT BARRED SPIRAL')
    const live = { stars: 10, whiteDwarfs: 0, neutronStars: 0, blackHoles: 0, stellarMass: 30, planets: 0, habitable: 0, age: 1 }
    expect(galaxyCardLines({ name: 'Vorlor', tag: 'LBG-0042' }, 'GIANT BARRED SPIRAL', live).type).toBe('TYPE GIANT BARRED SPIRAL · spinning, with arms')
    expect(galaxyCardLines({ name: 'Vorlor', tag: 'LBG-0042' }, 'STANDARD SPIRAL', live).type).toBe('TYPE STANDARD SPIRAL · spinning, with arms')
  })
})
