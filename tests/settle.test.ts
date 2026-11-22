import { afterEach, describe, expect, test } from 'bun:test'
import { ACCRETION } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature, settleFactor, starContactScale } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { createGameRegion } from '../src/worker/simHost'
import { Kind, radiusFor, type Bodies } from '../src/sim/bodies'
import { noWindHooks } from './mass-ledger'

const DEFAULTS = {
  settleStart: ACCRETION.settleStart,
  settleEnd: ACCRETION.settleEnd,
  oldHitFactor: ACCRETION.oldHitFactor,
}

function setSettle(oldHitFactor: number): void {
  Object.assign(ACCRETION, { settleStart: 30, settleEnd: 90, oldHitFactor })
}

afterEach(() => {
  Object.assign(ACCRETION, DEFAULTS)
})

function starPair(ages: [number, number], separation: number): { region: Region; bodies: Bodies; i: number; j: number } {
  const region = new Region(1).install(collisionsFeature).install(dustCapFeature).install(accretionFeature)
  const { bodies } = region
  const ids = [0, 1].map((k) => {
    const id = region.addBody({ kind: Kind.Star, x: k === 0 ? 0 : separation, y: 0, vx: k === 0 ? 0.5 : -0.5, vy: 0, mass: 20 })
    return id
  })
  const i = bodies.indexOf(ids[0])
  const j = bodies.indexOf(ids[1])
  bodies.age[i] = ages[0]
  bodies.age[j] = ages[1]
  bodies.radius[i] = radiusFor(Kind.Star, bodies.mass[i])
  bodies.radius[j] = radiusFor(Kind.Star, bodies.mass[j])
  return { region, bodies, i, j }
}

function contactDistance(): number {
  const probe = starPair([0, 0], 1)
  return 0.5 * ACCRETION.starHitScale * (probe.bodies.radius[probe.i] + probe.bodies.radius[probe.j])
}

describe('settleFactor', () => {
  test('is 1 up to settleStart, oldHitFactor from settleEnd, and monotone between', () => {
    setSettle(0.1)
    expect(settleFactor(0)).toBe(1)
    expect(settleFactor(ACCRETION.settleStart)).toBe(1)
    expect(settleFactor(ACCRETION.settleEnd)).toBe(0.1)
    expect(settleFactor(1000)).toBe(0.1)
    let previous = settleFactor(ACCRETION.settleStart)
    for (let age = ACCRETION.settleStart; age <= ACCRETION.settleEnd; age += 0.5) {
      const value = settleFactor(age)
      expect(value).toBeLessThanOrEqual(previous + 1e-12)
      previous = value
    }
  })

  test('is exactly neutral when oldHitFactor is 1', () => {
    setSettle(1)
    for (const age of [0, 30, 60, 90, 400]) {
      expect(settleFactor(age)).toBe(1)
    }
  })
})

describe('starContactScale', () => {
  test('is symmetric in its two ages and reduces to the base scale for young pairs', () => {
    setSettle(0.1)
    expect(starContactScale(10, 70)).toBe(starContactScale(70, 10))
    expect(starContactScale(5, 5)).toBe(ACCRETION.starHitScale)
    expect(starContactScale(200, 200)).toBeCloseTo(ACCRETION.starHitScale * 0.1, 12)
    expect(starContactScale(10, 200)).toBeCloseTo(ACCRETION.starHitScale * Math.sqrt(0.1), 12)
  })
})

describe('star-star contact', () => {
  noWindHooks()

  test('two old stars pass through each other with mass and momentum unchanged', () => {
    setSettle(0.1)
    const pair = starPair([200, 200], contactDistance())
    const before = pair.bodies.momentum()
    const massBefore = pair.bodies.mass[pair.i] + pair.bodies.mass[pair.j]
    pair.region.interactions.resolve(pair.region, pair.i, pair.j)
    const after = pair.bodies.momentum()
    expect(pair.bodies.count).toBe(2)
    expect(pair.bodies.mass[pair.i] + pair.bodies.mass[pair.j]).toBe(massBefore)
    expect(after.px).toBeCloseTo(before.px, 12)
    expect(after.py).toBeCloseTo(before.py, 12)
    expect(pair.bodies.kind[pair.i]).toBe(Kind.Star)
    expect(pair.bodies.kind[pair.j]).toBe(Kind.Star)
  })

  test('two young stars at the same distance still merge', () => {
    setSettle(0.1)
    const pair = starPair([0, 0], contactDistance())
    pair.region.interactions.resolve(pair.region, pair.i, pair.j)
    expect(pair.bodies.count).toBe(1)
    expect(pair.bodies.mass[0]).toBe(40)
  })

  test('two old stars merge at the same distance when oldHitFactor is 1', () => {
    setSettle(1)
    const pair = starPair([200, 200], contactDistance())
    pair.region.interactions.resolve(pair.region, pair.i, pair.j)
    expect(pair.bodies.count).toBe(1)
    expect(pair.bodies.mass[0]).toBe(40)
  })
})

describe('determinism', () => {
  test('a settle-enabled run is reproducible from the same seed', () => {
    setSettle(0.1)
    const run = (): string => {
      const region = createGameRegion(4)
      region.enqueue({ type: 'bang' })
      for (let s = 0; s < 900; s++) {
        region.step()
      }
      const { bodies } = region
      const rows: string[] = []
      for (let k = 0; k < bodies.count; k++) {
        rows.push(`${bodies.kind[k]}:${bodies.x[k]}:${bodies.y[k]}:${bodies.mass[k]}`)
      }
      return rows.join('|')
    }
    expect(run()).toBe(run())
  }, 60_000)
})
