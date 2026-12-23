import { describe, expect, test } from 'bun:test'
import { keepsPlanet, orbitOf, stableRange } from '../src/systems/binary'
import { drawnOffsetInto, drawnOrbitRadius } from '../src/systems/drawn'
import { pairDisplayOf, pairPeriod, type PairDisplay } from '../src/systems/pairDisplay'
import { clearShapeInto, drawnShapeOf, emptyPlaces, emptySpeeds, farthestOf, isShrunk, nearestOf, pairAnomaly, pairDistanceAU, pairMotionRate, pairPathOf, pairPlacesInto, pairSpeedsInto, pairYears, trueShapeOf, type PairShape } from '../src/systems/pairOrbit'
import { PAIR_DWARF_COOLING_AGE } from '../src/systems/pairOrbit.constants'
import { leadSunOf, pairStarOf } from '../src/systems/pairStars'
import { systemOfStar } from '../src/systems/seed'
import { GAME_MASS_PER_SUN, lifetimeOfMass } from '../src/systems/star'
import { outcomeOf } from '../src/features/stellarEvolution'
import { AU_PER_X } from '../src/systems/constants'

const TAU = 2 * Math.PI

function pair(over: Partial<PairDisplay> = {}): PairDisplay {
  return { regime: 'mid', stage: 'pair', mA: 12, mB: 4, sep: 6, lum: 1, lightMass: 12, a0: 6, e: 0.5, omega: 0.7, m0: 1.1, ...over }
}

/* Every pair the seeds give, as it is born. */
function* bornPairs(count: number): Generator<{ id: number; pair: PairDisplay }> {
  for (let id = 1; id <= count; id++) {
    const { q, a0 } = orbitOf(3, id)
    const born = pairDisplayOf(3, id, 1, 12, 12 * q, a0)
    if (born !== null) {
      yield { id, pair: born }
    }
  }
}

describe('two stars round their common centre', () => {
  test('the common centre stays on the body and splits the distance by mass', () => {
    const p = pair()
    const shape = drawnShapeOf(p)
    const at = emptyPlaces()
    for (let k = 0; k < 50; k++) {
      pairPlacesInto(at, shape, (TAU * k) / 50)
      expect(p.mA * at.ax + p.mB * at.bx).toBeCloseTo(0, 10)
      expect(p.mA * at.ay + p.mB * at.by).toBeCloseTo(0, 10)
      expect(Math.hypot(at.bx, at.by) / Math.hypot(at.ax, at.ay)).toBeCloseTo(p.mA / p.mB, 9)
      expect(Math.hypot(at.bx - at.ax, at.by - at.ay)).toBeCloseTo(at.sep, 10)
      expect(at.bx - at.ax).toBeCloseTo(at.ux * at.sep, 10)
    }
  })

  test('each path is an ellipse with a focus at the common centre', () => {
    const shape = drawnShapeOf(pair())
    const at = emptyPlaces()
    const c = Math.cos(shape.omega)
    const s = Math.sin(shape.omega)
    for (const [name, share] of [['a', -shape.shareA], ['b', 1 - shape.shareA]] as const) {
      const long = shape.a * share
      for (let k = 0; k < 40; k++) {
        pairPlacesInto(at, shape, (TAU * k) / 40)
        const [x, y] = name === 'a' ? [at.ax, at.ay] : [at.bx, at.by]
        /* The other focus lies 2ae from the centre, away from the nearest point; the two distances add up to 2a. */
        const other = Math.hypot(x + 2 * long * shape.e * c, y + 2 * long * shape.e * s)
        expect(Math.hypot(x, y) + other).toBeCloseTo(2 * Math.abs(long), 9)
      }
    }
  })

  test('equal areas are swept in equal times on the drawn path', () => {
    const p = pair({ e: 0.6 })
    const shape = drawnShapeOf(p)
    const steps = 4000
    const swept: number[] = []
    const at = emptyPlaces()
    let x = 0
    let y = 0
    for (let k = 0; k <= steps; k++) {
      pairPlacesInto(at, shape, pairAnomaly(p, (pairPeriod(p) * k) / steps))
      if (k > 0) {
        const slot = Math.floor(((k - 1) * 8) / steps)
        swept[slot] = (swept[slot] ?? 0) + (x * at.by - y * at.bx) / 2
      }
      x = at.bx
      y = at.by
    }
    const each = (Math.PI * (shape.a * (1 - shape.shareA)) ** 2 * Math.sqrt(1 - shape.e ** 2)) / 8
    for (const area of swept) {
      expect(area / each).toBeCloseTo(1, 4)
    }
  })

  test('it comes round after its period and is faster when near', () => {
    const p = pair()
    const shape = drawnShapeOf(p)
    const [one, two] = [emptyPlaces(), emptyPlaces()]
    pairPlacesInto(one, shape, pairAnomaly(p, 1234))
    pairPlacesInto(two, shape, pairAnomaly(p, 1234 + pairPeriod(p)))
    expect(two.ax).toBeCloseTo(one.ax, 6)
    expect(two.by).toBeCloseTo(one.by, 6)
    const [near, far] = [emptySpeeds(), emptySpeeds()]
    pairSpeedsInto(near, shape, 0, pairMotionRate(p))
    pairSpeedsInto(far, shape, Math.PI, pairMotionRate(p))
    expect(Math.hypot(near.bvx, near.bvy) / Math.hypot(far.bvx, far.bvy)).toBeCloseTo((1 + p.e) / (1 - p.e), 9)
  })

  test('the speeds are those of the places', () => {
    const p = pair()
    const shape = drawnShapeOf(p)
    const rate = pairMotionRate(p)
    const [before, after, v] = [emptyPlaces(), emptyPlaces(), emptySpeeds()]
    const h = 1e-3
    for (const t of [0, 300, 4000, 7777]) {
      pairPlacesInto(before, shape, pairAnomaly(p, t - h))
      pairPlacesInto(after, shape, pairAnomaly(p, t + h))
      pairSpeedsInto(v, shape, pairAnomaly(p, t), rate)
      expect((after.ax - before.ax) / (2 * h)).toBeCloseTo(v.avx, 6)
      expect((after.by - before.by) / (2 * h)).toBeCloseTo(v.bvy, 6)
    }
  })

  test('the baked path runs through both stars', () => {
    const shape = drawnShapeOf(pair({ e: 0.6 }))
    const path = pairPathOf(shape.e, shape.omega)
    const at = emptyPlaces()
    for (const k of [0, 40, 128, 200, 256]) {
      pairPlacesInto(at, shape, path.mean[k])
      expect(path.x[k] * shape.a * (1 - shape.shareA)).toBeCloseTo(at.bx, 5)
      expect(path.y[k] * shape.a * -shape.shareA).toBeCloseTo(at.ay, 5)
    }
  })
})

describe('drawn distances', () => {
  test('B never dips into the paths of the planets that circle A, nor a close pair reaches those that circle both', () => {
    let kept = 0
    const at = { dx: 0, dy: 0 }
    for (const { id, pair: p } of bornPairs(1500)) {
      const range = stableRange(p.a0, p.e, p.regime)
      const shape = drawnShapeOf(p)
      for (const planet of systemOfStar(3, id).planets) {
        if (!keepsPlanet(range, planet.x)) {
          continue
        }
        kept++
        /* The planet at its farthest, or its nearest to a close pair. */
        const turn = p.regime === 'close' ? 0 : Math.PI
        drawnOffsetInto(at, planet.x, planet.e, planet.omega, turn, planet.period, 0)
        const reach = Math.hypot(at.dx, at.dy)
        if (p.regime === 'close') {
          expect(farthestOf(shape) * Math.max(shape.shareA, 1 - shape.shareA)).toBeLessThan(reach)
        } else {
          expect(nearestOf(shape)).toBeGreaterThan(reach)
        }
      }
    }
    expect(kept).toBeGreaterThan(1000)
  })

  test('a wider pair is drawn wider, and none far wider than its planets are', () => {
    let last = 0
    for (const a0 of [1, 2, 5, 12, 30, 60, 150, 400]) {
      const p = pair({ a0, sep: a0, e: 0.6 })
      const { a } = drawnShapeOf(p)
      expect(a).toBeGreaterThan(last)
      expect(a / drawnOrbitRadius(a0)).toBeLessThan(1.8)
      last = a
    }
  })

  test('with no room at its nearest a path grows rounder, and never longer than it was or has to be', () => {
    const shape: PairShape = { a: 1, e: 0.5, omega: 0.3, shareA: 0.4 }
    const out = { ...shape }
    expect(clearShapeInto(out, shape, 0.4)).toEqual(shape)
    expect(clearShapeInto(out, shape, 0.8)).toMatchObject({ a: 1, omega: 0.3, shareA: 0.4 })
    expect(nearestOf(out)).toBeCloseTo(0.8, 12)
    expect(farthestOf(out)).toBeLessThan(farthestOf(shape))
    expect(clearShapeInto(out, shape, 3)).toMatchObject({ a: 3, e: 0 })
  })

  test('a common envelope leaves a nearer, round path', () => {
    const p = pair({ a0: 1, sep: 0.3, e: 0.4 })
    expect(isShrunk(p)).toBe(true)
    expect(trueShapeOf(p).e).toBe(0)
    expect(drawnShapeOf(p).a).toBeLessThan(drawnShapeOf(pair({ a0: 1, sep: 1, e: 0.4 })).a)
  })

  test('the planets circle A, or the middle of a close pair', () => {
    const at = emptyPlaces()
    const shape = drawnShapeOf(pair())
    pairPlacesInto(at, shape, 1, true)
    expect([at.cx, at.cy]).toEqual([at.ax, at.ay])
    pairPlacesInto(at, shape, 1)
    expect([at.cx, at.cy]).toEqual([0, 0])
  })
})

describe('what the card says', () => {
  test('two Suns an AU apart take 1/sqrt(2) of a year', () => {
    const p = pair({ mA: GAME_MASS_PER_SUN, mB: GAME_MASS_PER_SUN, sep: 1 / AU_PER_X, a0: 1 / AU_PER_X, e: 0.2 })
    expect(pairYears(p)).toBeCloseTo(Math.SQRT1_2, 9)
    expect(pairDistanceAU(p, 0)).toBeCloseTo(0.8, 9)
    expect(pairDistanceAU(p, Math.PI)).toBeCloseTo(1.2, 9)
  })

  test('each star has its own mass and life, and a dead one its past', () => {
    const p = pair({ mA: 24, mB: 6 })
    const body = { age: 40, life: 0.3, giant: false }
    expect(leadSunOf(p)).toBe(0)
    expect(pairStarOf(p, 0, body)).toMatchObject({ mass: 24, life: 0.3, dwarf: false })
    expect(pairStarOf(p, 1, body)).toMatchObject({ mass: 6, life: 40 / lifetimeOfMass(6), dwarf: false, giant: false })
    const dead = pair({ stage: 'wdStar', mA: outcomeOf(24).remnantMass, mB: 6 })
    const late = { age: lifetimeOfMass(24) + 50, life: 0.1, giant: false }
    expect(leadSunOf(dead)).toBe(1)
    expect(pairStarOf(dead, 1, late)).toMatchObject({ mass: 6, life: 0.1, dwarf: false })
    const a = pairStarOf(dead, 0, late)
    expect(a).toMatchObject({ mass: dead.mA, dwarf: true })
    expect(a.progenitor).toBeCloseTo(24, 9)
    /* A death nobody saw has no years; the mass still says what colour it has cooled to. */
    expect(a.deadFor).toBeNull()
    expect(a.cooled).toBeCloseTo(50, 6)
    const seen = pairStarOf(dead, 0, { ...late, diedAt: late.age - 20 })
    expect([seen.deadFor, seen.cooled]).toEqual([20, 20])
    /* However long dead, it is drawn pale and its age is told in words. */
    const old = pairStarOf(dead, 0, { ...late, age: late.age + 2000, diedAt: late.age - 50 })
    expect(old.cooled).toBe(PAIR_DWARF_COOLING_AGE)
    expect(old.deadFor).toBeCloseTo(2050, 6)
  })
})
