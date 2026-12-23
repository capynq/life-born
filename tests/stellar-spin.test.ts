import { describe, expect, test } from 'bun:test'
import { createGameRegion } from '../src/worker/gameRegion'
import { decayedFeed, FEED_TAU, holeEddington, holeFeed, holeSense, noteMeal, spinOn } from '../src/features/stellarSpin'
import { Kind } from '../src/sim/bodies'
import {
  accretedOmega,
  birthOmega,
  breakupOmega,
  DAY_S,
  defaultOmega,
  eddingtonRatio,
  giantSwell,
  NS_BIRTH_MASS,
  nsBeta,
  nsDeathPeriod,
  nsEquilibriumPeriod,
  omegaNow,
  periodS,
  pulsarOn,
  remnantOmega,
  SALPETER_GAME_S,
  SEC_PER_GAME_S,
  starTempK,
} from '../src/systems/spin'
import { starKindOf } from '../src/render/closeStarLook'
import { starLook } from '../src/ui/starPortrait'

const SUN = 12
const WD_MASS = 20
const days = (omega: number): number => periodS(omega) / DAY_S

function starDays(mass: number, age: number, u = 0.5): number {
  return days(omegaNow(Kind.Star, mass, age, birthOmega(mass, u, 1), 0))
}

describe('the spin rule (LB-77)', () => {
  test('keys on the temperature the close-up and the card draw (m/12)', () => {
    for (const mass of [1, 4, 6, 12, 18, 24, 36, 60]) {
      expect(starLook(Kind.Star, 0, mass).face?.surface.kind).toBe(starKindOf(starTempK(mass)))
    }
  })

  test('cool stars are born disc-locked at 1 to 10 days, hot stars at 10% to 60% of breakup', () => {
    expect(days(birthOmega(SUN, 0, 1))).toBeCloseTo(1, 6)
    expect(days(birthOmega(SUN, 1, 1))).toBeCloseTo(10, 6)
    expect(days(birthOmega(SUN, 0.5, 1))).toBeCloseTo(Math.sqrt(10), 6)
    const hot = 30
    expect(starTempK(hot)).toBeGreaterThan(6250)
    expect(birthOmega(hot, 0, 1) / breakupOmega(Kind.Star, hot)).toBeCloseTo(0.1, 9)
    expect(birthOmega(hot, 1, -1) / breakupOmega(Kind.Star, hot)).toBeCloseTo(-0.6, 9)
  })

  test('period table: cool stars brake with age (Skumanich), slower for cooler stars; hot stars brake little over their life', () => {
    const table = [2, 6, 12, 18, 30].map((mass) => [5, 60, 300, 900, 2400].map((age) => starDays(mass, age)))
    for (const row of table.slice(0, 3)) {
      for (let k = 1; k < row.length; k++) {
        expect(row[k]).toBeGreaterThan(row[k - 1])
      }
    }
    expect(table[0][4]).toBeGreaterThan(table[1][4])
    expect(table[1][4]).toBeGreaterThan(table[2][4])
    expect(table[2][4]).toBeGreaterThan(table[3][4])
    expect(table[4][2] / table[4][0]).toBeLessThan(1.1)
    expect(table[2][2] / table[2][0]).toBeGreaterThan(3)
    const sunNow = starDays(SUN, 1655, 0.6)
    expect(sunNow).toBeGreaterThan(22)
    expect(sunNow).toBeLessThan(28)
    expect(table[0][4]).toBeGreaterThan(50)
    expect(table[0][4]).toBeLessThan(90)
  })

  test('a giant turns slower by its swell squared, and the sense is kept', () => {
    const born = birthOmega(SUN, 0.5, -1)
    const ms = omegaNow(Kind.Star, SUN, 900, born, 0)
    const giant = omegaNow(Kind.Star, SUN, 900, born, 0, 1)
    expect(giantSwell(1)).toBe(50)
    expect(giant / ms).toBeCloseTo(1 / 2500, 9)
    expect(giant).toBeLessThan(0)
  })

  test('a body with no stored rotation reads as the default for its kind', () => {
    expect(omegaNow(Kind.WhiteDwarf, WD_MASS, 100, 0, 0)).toBeCloseTo(defaultOmega(Kind.WhiteDwarf, WD_MASS), 12)
    expect(days(defaultOmega(Kind.WhiteDwarf, WD_MASS))).toBeCloseTo(1.5, 9)
    expect(periodS(defaultOmega(Kind.NeutronStar, NS_BIRTH_MASS))).toBeCloseTo(0.2, 9)
    expect(omegaNow(Kind.BlackHole, 100, 10, 0, 0)).toBe(0)
  })

  test('white dwarfs and neutron stars take their period from the progenitor', () => {
    const fromDays = (d: number): number => (2 * Math.PI) / (d * DAY_S)
    expect(days(remnantOmega(Kind.WhiteDwarf, WD_MASS, fromDays(1)))).toBeCloseTo(1.5, 9)
    expect(days(remnantOmega(Kind.WhiteDwarf, WD_MASS, fromDays(32)))).toBeCloseTo(3, 9)
    expect(days(remnantOmega(Kind.WhiteDwarf, WD_MASS, fromDays(1e9)))).toBeCloseTo(20, 9)
    expect(remnantOmega(Kind.WhiteDwarf, WD_MASS, -fromDays(4))).toBeLessThan(0)
    expect(periodS(remnantOmega(Kind.NeutronStar, NS_BIRTH_MASS, fromDays(2)))).toBeCloseTo(0.2, 9)
    expect(periodS(remnantOmega(Kind.NeutronStar, NS_BIRTH_MASS, fromDays(0.5)))).toBeCloseTo(0.1, 9)
    expect(periodS(remnantOmega(Kind.NeutronStar, NS_BIRTH_MASS, fromDays(1e4)))).toBeCloseTo(1, 9)
    expect(remnantOmega(Kind.BlackHole, 100, fromDays(1))).toBe(0)
  })

  test('a young pulsar fades after about 10.5 game-s', () => {
    const born = (2 * Math.PI) / 0.11
    const offAt = (nsDeathPeriod(NS_BIRTH_MASS) ** 2 - 0.11 ** 2) / (nsBeta(NS_BIRTH_MASS) * SEC_PER_GAME_S)
    expect(offAt).toBeGreaterThan(10)
    expect(offAt).toBeLessThan(11.5)
    expect(pulsarOn(NS_BIRTH_MASS, omegaNow(Kind.NeutronStar, NS_BIRTH_MASS, 10, born, 0))).toBe(true)
    expect(pulsarOn(NS_BIRTH_MASS, omegaNow(Kind.NeutronStar, NS_BIRTH_MASS, 11.5, born, 0))).toBe(false)
    expect(nsDeathPeriod(NS_BIRTH_MASS)).toBeCloseTo(4.31, 2)
  })

  test('accretion spins up to breakup at most; a fed neutron star stops at its equilibrium and keeps beaming (recycled)', () => {
    const slow = birthOmega(SUN, 1, 1)
    expect(accretedOmega(Kind.Star, SUN, slow, 2.5)).toBeCloseTo(breakupOmega(Kind.Star, SUN + 2.5), 12)
    expect(accretedOmega(Kind.Star, SUN, -slow, 2.5)).toBeLessThan(0)
    const wd = accretedOmega(Kind.WhiteDwarf, WD_MASS, defaultOmega(Kind.WhiteDwarf, WD_MASS), 0.5)
    expect(wd).toBeGreaterThan(defaultOmega(Kind.WhiteDwarf, WD_MASS))
    expect(wd).toBeLessThan(breakupOmega(Kind.WhiteDwarf, WD_MASS + 0.5))
    const old = omegaNow(Kind.NeutronStar, NS_BIRTH_MASS, 200, (2 * Math.PI) / 0.11, 0)
    expect(pulsarOn(NS_BIRTH_MASS, old)).toBe(false)
    const fed = NS_BIRTH_MASS + 2.5
    const recycled = accretedOmega(Kind.NeutronStar, NS_BIRTH_MASS, old, 2.5)
    expect(periodS(recycled)).toBeCloseTo(nsEquilibriumPeriod(fed), 12)
    expect(periodS(recycled)).toBeLessThan(0.02)
    expect(pulsarOn(fed, omegaNow(Kind.NeutronStar, fed, 1200, recycled, 200))).toBe(true)
  })

  test('the Eddington ratio is rate times the Salpeter time over mass', () => {
    expect(SALPETER_GAME_S).toBeCloseTo(16.19, 2)
    expect(eddingtonRatio(1.25, 150)).toBeCloseTo(0.1349, 3)
    expect(eddingtonRatio(1, 0)).toBe(0)
  })
})

describe('the stellarSpin feature hooks', () => {
  function region(): ReturnType<typeof createGameRegion> {
    return createGameRegion(1, { threads: 0 })
  }

  test('is installed by default and can be disabled', () => {
    expect(spinOn(region())).toBe(true)
    expect(spinOn(createGameRegion(1, { threads: 0, disable: ['stellarSpin'] }))).toBe(false)
  })

  test('a hole meal feeds an average with time constant feed_tau, signed by its angular momentum; a hole merger sums both', () => {
    const r = region()
    const holeId = r.addBody({ kind: Kind.BlackHole, x: 0, y: 0, mass: 150 })
    const gasId = r.addBody({ kind: Kind.Dust, x: 1, y: 0, vx: 0, vy: -1, mass: 2.5 })
    noteMeal(r, r.bodies.indexOf(holeId), r.bodies.indexOf(gasId))
    const feed = holeFeed(r)
    expect(decayedFeed(feed, holeId, r.time)).toBeCloseTo(2.5 / FEED_TAU, 12)
    expect(decayedFeed(feed, holeId, r.time + FEED_TAU)).toBeCloseTo(2.5 / FEED_TAU / Math.E, 12)
    expect(holeSense(feed, holeId)).toBe(-1)
    expect(holeEddington(r, r.bodies.indexOf(holeId))).toBeCloseTo(eddingtonRatio(1.25, 150), 12)
    const otherId = r.addBody({ kind: Kind.BlackHole, x: 5, y: 0, mass: 40 })
    const starId = r.addBody({ kind: Kind.Star, x: 6, y: 0, vx: 0, vy: 1, mass: 12 })
    noteMeal(r, r.bodies.indexOf(otherId), r.bodies.indexOf(starId))
    noteMeal(r, r.bodies.indexOf(holeId), r.bodies.indexOf(otherId))
    expect(decayedFeed(feed, holeId, r.time)).toBeCloseTo(1.25 + 6, 12)
    expect(feed.rate[otherId]).toBeUndefined()
    expect(holeSense(feed, holeId)).toBe(1)
  })

  test('swallowed whole: a star into a hole above the Hills mass, or a remnant, does not light the disc', () => {
    const r = region()
    const holeId = r.addBody({ kind: Kind.BlackHole, x: 0, y: 0, mass: 1000 })
    const starId = r.addBody({ kind: Kind.Star, x: 1, y: 0, mass: 12 })
    const wdId = r.addBody({ kind: Kind.WhiteDwarf, x: -1, y: 0, mass: 20 })
    noteMeal(r, r.bodies.indexOf(holeId), r.bodies.indexOf(starId))
    noteMeal(r, r.bodies.indexOf(holeId), r.bodies.indexOf(wdId))
    expect(decayedFeed(holeFeed(r), holeId, r.time)).toBe(0)
  })

  test('a meal spins up a grown star and a white dwarf, but not a protostar', () => {
    const r = region()
    const { bodies } = r
    const protoId = r.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 12 })
    const grownId = r.addBody({ kind: Kind.Star, x: 50, y: 0, mass: 12 })
    const wdId = r.addBody({ kind: Kind.WhiteDwarf, x: 100, y: 0, mass: 20 })
    bodies.age[bodies.indexOf(grownId)] = 40
    bodies.age[bodies.indexOf(wdId)] = 40
    for (const id of [protoId, grownId, wdId]) {
      const gasId = r.addBody({ kind: Kind.Dust, x: bodies.x[bodies.indexOf(id)] + 1, y: 0, mass: 0.5 })
      noteMeal(r, bodies.indexOf(id), bodies.indexOf(gasId))
    }
    expect(bodies.rot[bodies.indexOf(protoId)]).toBe(0)
    expect(bodies.rot[bodies.indexOf(grownId)]).toBeGreaterThan(defaultOmega(Kind.Star, 12))
    expect(bodies.rotAge[bodies.indexOf(grownId)]).toBe(40)
    expect(bodies.rot[bodies.indexOf(wdId)]).toBeGreaterThan(defaultOmega(Kind.WhiteDwarf, 20))
  })

  test('with the feature disabled, a meal changes nothing', () => {
    const r = createGameRegion(1, { threads: 0, disable: ['stellarSpin'] })
    const holeId = r.addBody({ kind: Kind.BlackHole, x: 0, y: 0, mass: 150 })
    const gasId = r.addBody({ kind: Kind.Dust, x: 1, y: 0, mass: 2.5 })
    noteMeal(r, r.bodies.indexOf(holeId), r.bodies.indexOf(gasId))
    expect(Object.hasOwn(r.featureState, 'holeFeed')).toBe(false)
    expect(holeEddington(r, r.bodies.indexOf(holeId))).toBe(0)
  })
})
