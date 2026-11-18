import { describe, expect, test } from 'bun:test'
import { BLACK_HOLE, GAME_SIM, SMBH } from '../src/config'
import type { SimEvent } from '../src/engine/events'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { capState, jetState, retainedOf } from '../src/features/blackHoleJets'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature, type DustCapState } from '../src/features/dustCap'
import type { HaloRecord, HaloState } from '../src/features/halos/model'
import { fillHoleStates, HOLE_STATE, smbhFeature, targetFor } from '../src/features/smbh'
import { Kind, radiusFor } from '../src/sim/bodies'
import { createGameRegion } from '../src/worker/simHost'

const MEAL = 12
const ODD_MEAL = 12.3
const CENSUS_EVERY_STEP = 1000

function makeRegion(seed = 5): Region {
  return new Region(seed, GAME_SIM).install(collisionsFeature).install(dustCapFeature).install(accretionFeature).install(smbhFeature)
}

function setCap(region: Region, cap: number): void {
  region.state<DustCapState>('dustCap', () => ({ cap: 0, maxCap: 2500, collisions: 0 })).cap = cap
}

function withSmbh(values: Partial<Record<keyof typeof SMBH, number | 'vent' | 'decline'>>, body: () => void): void {
  const saved = {
    censusHz: SMBH.censusHz,
    friction: SMBH.friction,
    frictionMass: SMBH.frictionMass,
    fullRule: SMBH.fullRule,
  }
  const savedBh = { absorbStick: BLACK_HOLE.absorbStick, radiusScale: BLACK_HOLE.radiusScale, retain: BLACK_HOLE.retain }
  Object.assign(SMBH, values)
  Object.assign(BLACK_HOLE, { absorbStick: 1, radiusScale: 1, retain: 0.5 })
  try {
    body()
  } finally {
    Object.assign(SMBH, saved)
    Object.assign(BLACK_HOLE, savedBh)
  }
}

function feedStar(region: Region, holeId: number, mass = MEAL): number {
  const { bodies } = region
  const hole = bodies.indexOf(holeId)
  const reach = 0.5 * (bodies.radius[hole] + radiusFor(Kind.Star, mass))
  return region.addBody({ kind: Kind.Star, x: bodies.x[hole] + reach, y: bodies.y[hole], vx: 0, vy: 0, mass })
}

function addHole(region: Region, mass: number, x = 0, y = 0, vx = 0, vy = 0): number {
  return region.addBody({ kind: Kind.BlackHole, x, y, vx, vy, mass })
}

function massOf(region: Region, id: number): number {
  return region.bodies.mass[region.bodies.indexOf(id)]
}

function ownedOf(region: Region, id: number): number {
  return jetState(region).owed[id] ?? 0
}

function feedMeal(region: Region, holeId: number, mass = MEAL): void {
  const { bodies } = region
  const hole = bodies.indexOf(holeId)
  const reach = 0.5 * (bodies.radius[hole] + radiusFor(Kind.Star, mass))
  region.addBody({ kind: Kind.Star, x: bodies.x[hole] + reach, y: bodies.y[hole], vx: 0, vy: 0, mass })
  region.step()
}

function idle(region: Region, steps: number, onStep?: () => void): SimEvent[] {
  const events: SimEvent[] = []
  for (let s = 0; s < steps; s++) {
    region.step()
    onStep?.()
    events.push(...region.events.drain())
  }
  return events
}

function totalWithVented(region: Region): number {
  return region.bodies.totalMass() + capState(region).ventedToVoid
}

describe('central black hole cap', () => {
  test('the switch off installs nothing', () => {
    const region = createGameRegion(2, { threads: 0 })
    expect(region.installed.includes('smbh')).toBe(false)
    const on = createGameRegion(2, { threads: 0, smbh: true })
    expect(on.installed.includes('smbh')).toBe(true)
  })

  test('a meal at target goes whole to void, with no new jet dust', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP }, () => {
      const region = makeRegion()
      setCap(region, 2500)
      const target = targetFor(0)
      const id = addHole(region, target)
      const start = totalWithVented(region)
      let added = 0
      let jets = 0
      for (let k = 0; k < 40; k++) {
        feedMeal(region, id)
        added += MEAL
        jets += idle(region, 12).flatMap((e) => (e.type === 'blackHoleJet' ? [e] : [])).length
        expect(massOf(region, id)).toBeLessThanOrEqual(target + 1e-9)
      }
      expect(jets).toBe(0)
      expect(ownedOf(region, id)).toBe(0)
      expect(capState(region).ventedToVoid).toBeCloseTo(40 * MEAL, 6)
      expect(Math.abs(totalWithVented(region) - (start + added))).toBeLessThanOrEqual(1e-9 * (start + added))
    })
  })

  test('a hole below target sends only its below-target share to jets, and vents the rest once it reaches target', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP }, () => {
      const region = makeRegion()
      setCap(region, 2500)
      const target = targetFor(0)
      const id = addHole(region, target - 7.3)
      const start = totalWithVented(region)
      let added = 0
      let belowMeals = 0
      let jetMass = 0
      for (let k = 0; k < 80; k++) {
        if (retainedOf(region, id) < target - 1e-6) {
          belowMeals++
        }
        feedMeal(region, id, ODD_MEAL)
        added += ODD_MEAL
        jetMass += idle(region, 12).reduce((sum, e) => (e.type === 'blackHoleJet' ? sum + e.mass : sum), 0)
        expect(retainedOf(region, id)).toBeLessThanOrEqual(target + 1e-9)
      }
      const owedShare = (1 - BLACK_HOLE.retain) * ODD_MEAL * belowMeals
      expect(jetMass + ownedOf(region, id)).toBeCloseTo(owedShare, 6)
      expect(jetMass).toBeGreaterThan(0)
      expect(capState(region).ventedToVoid).toBeGreaterThan(0)
      expect(massOf(region, id) - ownedOf(region, id)).toBeCloseTo(target, 6)
      expect(Math.abs(totalWithVented(region) - (start + added))).toBeLessThanOrEqual(1e-9 * (start + added))
    })
  })

  test('a central hole fed 200 meals with no jet headroom never exceeds target and sends all of it to void', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP }, () => {
      const region = makeRegion()
      setCap(region, 0)
      const target = targetFor(0)
      const id = addHole(region, target)
      const start = totalWithVented(region)
      let added = 0
      for (let k = 0; k < 200; k++) {
        feedMeal(region, id)
        added += MEAL
        idle(region, 4, () => {
          expect(massOf(region, id)).toBeLessThanOrEqual(target + 1e-9)
        })
      }
      expect(capState(region).ventedToVoid).toBeCloseTo(200 * MEAL, 6)
      expect(Math.abs(totalWithVented(region) - (start + added))).toBeLessThanOrEqual(1e-9 * (start + added))
    })
  })

  test('with no headroom a meal above target leaves for void at once, not after a delay', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP }, () => {
      const region = makeRegion()
      setCap(region, 0)
      const target = targetFor(0)
      const id = addHole(region, target)
      feedMeal(region, id)
      expect(massOf(region, id)).toBeCloseTo(target, 9)
      expect(capState(region).ventedToVoid).toBeCloseTo(MEAL, 9)
      expect(ownedOf(region, id)).toBe(0)
    })
  })

  test('the hole works on the hostRadius path with halos off, and targets follow the stars inside it', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP }, () => {
      const region = makeRegion()
      setCap(region, 2500)
      const id = addHole(region, 150)
      region.addBody({ kind: Kind.Star, x: 60, y: 0, vx: 0, vy: 0, mass: 2000 })
      region.step()
      expect(capState(region).central[id]).toBe(true)
      expect(capState(region).targets[id]).toBeCloseTo(targetFor(2000), 9)
      expect(targetFor(2000)).toBe(200)
    })
  })

  test('an excess above target found by the census leaves for void, with no jet dust', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP }, () => {
      const region = makeRegion()
      setCap(region, 2500)
      const id = addHole(region, 170)
      const events = idle(region, 60)
      expect(massOf(region, id)).toBeCloseTo(targetFor(0), 6)
      expect(capState(region).ventedToVoid).toBeCloseTo(170 - targetFor(0), 6)
      expect(events.filter((e) => e.type === 'blackHoleJet').length).toBe(0)
    })
  })

  test('holesMerged fires with central true when the keeper is central and false when a heavier hole sits inside its central radius', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP }, () => {
      const alone = makeRegion(7)
      setCap(alone, 2500)
      const keepA = addHole(alone, 200, 0, 0)
      const lostA = addHole(alone, 100, 300, 0)
      idle(alone, 2)
      expect(capState(alone).central[keepA]).toBe(true)
      alone.bodies.x[alone.bodies.indexOf(lostA)] = 2
      const mergedA = idle(alone, 3).flatMap((e) => (e.type === 'holesMerged' ? [e] : []))
      expect(mergedA.length).toBe(1)
      expect(mergedA[0].keepId).toBe(keepA)
      expect(mergedA[0].central).toBe(true)
      expect(mergedA[0].massKeep).toBeCloseTo(targetFor(0), 9)
      expect(mergedA[0].massLost).toBeCloseTo(100, 9)

      const crowded = makeRegion(8)
      setCap(crowded, 2500)
      const heavy = addHole(crowded, 300, 0, 0)
      const keepB = addHole(crowded, 200, 0, 16)
      const lostB = addHole(crowded, 100, 300, 0)
      idle(crowded, 1)
      expect(capState(crowded).central[heavy]).toBe(true)
      expect(capState(crowded).central[keepB]).toBe(false)
      crowded.bodies.x[crowded.bodies.indexOf(lostB)] = 3
      crowded.bodies.y[crowded.bodies.indexOf(lostB)] = 16
      const mergedB = idle(crowded, 3).flatMap((e) => (e.type === 'holesMerged' ? [e] : []))
      expect(mergedB.length).toBe(1)
      expect(mergedB[0].keepId).toBe(keepB)
      expect(mergedB[0].central).toBe(false)
    })
  })

  test('friction at zero leaves a moving hole untouched, and friction above zero slows it without reversing it', () => {
    const run = (friction: number): number => {
      let vx = 0
      withSmbh({ censusHz: CENSUS_EVERY_STEP, friction, frictionMass: 100 }, () => {
        const region = makeRegion(9)
        setCap(region, 2500)
        const halo: HaloRecord = {
          uid: 0,
          anchorId: region.addBody({ kind: Kind.Halo, x: 0, y: 0, vx: 0, vy: 0, mass: 0 }),
          M: 5000,
          r_t: 100,
          bornAt: 0,
          mergedFrom: [],
          grainsAbsorbed: 0,
          stellarMass: 0,
          starCount: 0,
          gasMass: 0,
          centralHoleId: -1,
          members: [],
          massRef: 5000,
        }
        region.state<HaloState>('halos', () => ({ nextUid: 1, records: [], frozenLength: 0, candidates: [], captures: [], encounters: [] })).records.push(halo)
        const hole = addHole(region, 400, 20, 0, 5, 0)
        idle(region, 60)
        vx = region.bodies.vx[region.bodies.indexOf(hole)]
      })
      return vx
    }
    expect(run(0)).toBeCloseTo(5, 9)
    const slowed = run(1e4)
    expect(slowed).toBeLessThan(5)
    expect(slowed).toBeGreaterThanOrEqual(0)
  })

  test('the hole-state byte marks central at-cap, central below target, and non-central holes', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP }, () => {
      const region = makeRegion(11)
      setCap(region, 2500)
      const heavy = addHole(region, 300, 0, 0)
      const inner = addHole(region, 200, 0, 16)
      const light = addHole(region, 100, 500, 0)
      region.step()
      const states = new Uint8Array(region.bodies.count)
      fillHoleStates(region, states)
      expect(states[region.bodies.indexOf(heavy)]).toBe(HOLE_STATE.atCap)
      expect(states[region.bodies.indexOf(inner)]).toBe(HOLE_STATE.nonCentral)
      expect(states[region.bodies.indexOf(light)]).toBe(HOLE_STATE.belowTarget)
    })
  })

  test('under decline a capped central hole refuses a star: both survive and the hole keeps its mass', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP, fullRule: 'decline' }, () => {
      const region = makeRegion()
      setCap(region, 2500)
      const target = targetFor(0)
      const id = addHole(region, target)
      idle(region, 1)
      const star = feedStar(region, id)
      const events = idle(region, 60)
      expect(region.bodies.indexOf(star)).toBeGreaterThanOrEqual(0)
      expect(region.bodies.indexOf(id)).toBeGreaterThanOrEqual(0)
      expect(massOf(region, id)).toBeCloseTo(target, 12)
      expect(events.filter((e) => e.type === 'blackHoleCapture').length).toBe(0)
      expect(capState(region).refusedBy.star.count).toBeGreaterThan(0)
      expect(capState(region).refusedIds.has(region.bodies.id[region.bodies.indexOf(star)])).toBe(true)
      expect(capState(region).ventedToVoid).toBe(0)
    })
  })

  test('under decline a central hole below target still eats, and keeps the overshoot instead of venting it', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP, fullRule: 'decline' }, () => {
      const region = makeRegion()
      setCap(region, 2500)
      const target = targetFor(0)
      const id = addHole(region, target - 1)
      idle(region, 1)
      const star = feedStar(region, id)
      idle(region, 2)
      expect(region.bodies.indexOf(star)).toBe(-1)
      expect(retainedOf(region, id)).toBeCloseTo(target + MEAL / 2 - 1, 6)
      expect(capState(region).ventedToVoid).toBe(0)
      expect(capState(region).eatenBy.centralBelow.count).toBe(1)
      expect(capState(region).excessMax).toBeCloseTo(5, 6)
    })
  })

  test('under decline a hole-hole merge into a capped central hole is accepted and nothing is vented', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP, fullRule: 'decline' }, () => {
      const region = makeRegion(7)
      setCap(region, 2500)
      const target = targetFor(0)
      const keep = addHole(region, target, 0, 0)
      const lost = addHole(region, 40, 300, 0)
      idle(region, 2)
      expect(capState(region).central[keep]).toBe(true)
      region.bodies.x[region.bodies.indexOf(lost)] = 2
      const merged = idle(region, 3).flatMap((e) => (e.type === 'holesMerged' ? [e] : []))
      expect(merged.length).toBe(1)
      expect(region.bodies.indexOf(lost)).toBe(-1)
      expect(massOf(region, keep)).toBeCloseTo(target + 40, 9)
      expect(capState(region).ventedToVoid).toBe(0)
    })
  })

  test('under decline no hole vents, and a non-central hole keeps its excess above the floor', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP, fullRule: 'decline' }, () => {
      const region = makeRegion(8)
      setCap(region, 2500)
      const heavy = addHole(region, 300, 0, 0)
      const inner = addHole(region, 200, 0, 16)
      idle(region, 2)
      expect(capState(region).central[heavy]).toBe(true)
      expect(capState(region).central[inner]).toBe(false)
      expect(massOf(region, heavy)).toBeCloseTo(300, 9)
      expect(massOf(region, inner)).toBeCloseTo(200, 9)
      expect(capState(region).ventedToVoid).toBe(0)
    })
  })

  test('under decline the mass of refused stars stays in the galaxy: nothing is vented and total mass is conserved', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP, fullRule: 'decline' }, () => {
      const region = makeRegion()
      setCap(region, 2500)
      const id = addHole(region, targetFor(0))
      idle(region, 1)
      const start = totalWithVented(region)
      let added = 0
      for (let k = 0; k < 20; k++) {
        feedStar(region, id)
        added += MEAL
        idle(region, 12)
      }
      expect(capState(region).ventedToVoid).toBe(0)
      expect(Math.abs(totalWithVented(region) - (start + added))).toBeLessThanOrEqual(1e-9 * (start + added))
    })
  })
})
