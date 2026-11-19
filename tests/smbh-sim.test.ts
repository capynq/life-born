import { describe, expect, test } from 'bun:test'
import { BLACK_HOLE, GAME_SIM, SMBH } from '../src/config'
import type { SimEvent } from '../src/engine/events'
import { Region } from '../src/engine/region'
import { accretionFeature } from '../src/features/accretion'
import { capState, fedOf, jetState, mergedOf, retainedOf } from '../src/features/blackHoleJets'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature, type DustCapState } from '../src/features/dustCap'
import type { HaloRecord, HaloState } from '../src/features/halos/model'
import { fillHoleStates, HOLE_STATE, smbhFeature, targetFor } from '../src/features/smbh'
import { Kind, radiusFor } from '../src/sim/bodies'
import { createGameRegion } from '../src/worker/simHost'

const MEAL = 12
const ODD_MEAL = 12.3
const CENSUS_EVERY_STEP = 1000
const GROUP_START = 60
const GROUP_STEP = 40
const GROUP_STARS = 12
const GROUP_STAR_MASS = 1
const FAR_Y = 1000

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

interface Hold {
  id: number
  x: number
  y: number
}

const holds = new WeakMap<Region, Hold[]>()

function addGroup(region: Region, y = 0, stars = GROUP_STARS, mass = GROUP_STAR_MASS): number[] {
  const ids = Array.from({ length: stars }, (_, k) => region.addBody({ kind: Kind.Star, x: GROUP_START + GROUP_STEP * k, y, vx: 0, vy: 0, mass }))
  const pinned = holds.get(region) ?? []
  for (const id of ids) {
    const i = region.bodies.indexOf(id)
    pinned.push({ id, x: region.bodies.x[i], y: region.bodies.y[i] })
  }
  holds.set(region, pinned)
  return ids
}

function holdHole(region: Region, id: number): void {
  const i = region.bodies.indexOf(id)
  const pinned = holds.get(region) ?? []
  pinned.push({ id, x: region.bodies.x[i], y: region.bodies.y[i] })
  holds.set(region, pinned)
}

function settleHolds(region: Region): void {
  const { bodies } = region
  for (const hold of holds.get(region) ?? []) {
    const i = bodies.indexOf(hold.id)
    if (i >= 0) {
      bodies.x[i] = hold.x
      bodies.y[i] = hold.y
      bodies.vx[i] = 0
      bodies.vy[i] = 0
    }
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
  feedStar(region, holeId, mass)
  region.step()
  settleHolds(region)
}

function idle(region: Region, steps: number, onStep?: () => void): SimEvent[] {
  const events: SimEvent[] = []
  for (let s = 0; s < steps; s++) {
    region.step()
    settleHolds(region)
    onStep?.()
    events.push(...region.events.drain())
  }
  return events
}

function totalWithVented(region: Region): number {
  return region.bodies.totalMass() + capState(region).ventedToVoid
}

function centralCount(region: Region): number {
  const log = capState(region).centralLog
  return log[log.length - 1]?.[1] ?? 0
}

describe('central black hole cap', () => {
  test('the switch off installs nothing', () => {
    const region = createGameRegion(2, { threads: 0, cosmos: false, smbh: false })
    expect(region.installed.includes('smbh')).toBe(false)
    const on = createGameRegion(2, { threads: 0, cosmos: false, smbh: true })
    expect(on.installed.includes('smbh')).toBe(true)
  })

  test('a meal at target goes whole to void, with no new jet dust', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP }, () => {
      const region = makeRegion()
      setCap(region, 2500)
      addGroup(region)
      const target = targetFor(GROUP_STARS * GROUP_STAR_MASS)
      const id = addHole(region, target)
      holdHole(region, id)
      idle(region, 1)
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
      addGroup(region)
      const target = targetFor(0)
      const id = addHole(region, target - 7.3)
      holdHole(region, id)
      idle(region, 1)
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
      addGroup(region)
      const target = targetFor(0)
      const id = addHole(region, target)
      holdHole(region, id)
      idle(region, 1)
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
      addGroup(region)
      const target = targetFor(0)
      const id = addHole(region, target)
      holdHole(region, id)
      idle(region, 1)
      feedMeal(region, id)
      expect(massOf(region, id)).toBeCloseTo(target, 9)
      expect(capState(region).ventedToVoid).toBeCloseTo(MEAL, 9)
      expect(ownedOf(region, id)).toBe(0)
    })
  })

  test('the host is the star group: its stellar mass sets the target, and fewer than hostMinStars stars host nothing', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP }, () => {
      const region = makeRegion()
      setCap(region, 2500)
      const stars = addGroup(region)
      region.bodies.mass[region.bodies.indexOf(stars[0])] = 2000 - (GROUP_STARS - 1) * GROUP_STAR_MASS
      const id = addHole(region, 150)
      region.step()
      expect(capState(region).central[id]).toBe(true)
      expect(capState(region).hosts[id]).toBeCloseTo(2000, 9)
      expect(capState(region).targets[id]).toBeCloseTo(targetFor(2000), 9)
      expect(targetFor(2000)).toBe(200)

      const sparse = makeRegion(6)
      setCap(sparse, 2500)
      addGroup(sparse, 0, GROUP_STARS - 1)
      const lone = addHole(sparse, 170)
      idle(sparse, 2)
      expect(capState(sparse).central[lone]).toBe(false)
      expect(massOf(sparse, lone)).toBe(170)
    })
  })

  test('an excess above target found by the census leaves for void, with no jet dust', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP }, () => {
      const region = makeRegion()
      setCap(region, 2500)
      addGroup(region)
      const id = addHole(region, 170)
      const events = idle(region, 60)
      expect(massOf(region, id)).toBeCloseTo(targetFor(0), 6)
      expect(capState(region).ventedToVoid).toBeCloseTo(170 - targetFor(0), 6)
      expect(events.filter((e) => e.type === 'blackHoleJet').length).toBe(0)
    })
  })

  test('one central per group: the heaviest hole a group holds is central, and every group gets its own', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP }, () => {
      const region = makeRegion(8)
      setCap(region, 2500)
      addGroup(region)
      const heavy = addHole(region, 300, 0, 0)
      const light = addHole(region, 100, 0, -60)
      addGroup(region, FAR_Y)
      const far = addHole(region, 120, 0, FAR_Y)
      idle(region, 2)
      const state = capState(region)
      expect(state.central[heavy]).toBe(true)
      expect(state.central[light]).toBe(false)
      expect(state.central[far]).toBe(true)
      expect(centralCount(region)).toBe(2)
    })
  })

  test('a non-central hole is uncapped under vent: nothing vents from it and its meals are eaten', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP, fullRule: 'vent' }, () => {
      const region = makeRegion(8)
      setCap(region, 2500)
      addGroup(region)
      const heavy = addHole(region, 300, 0, 0)
      const inner = addHole(region, 200, 0, 16)
      idle(region, 3)
      expect(capState(region).central[inner]).toBe(false)
      expect(massOf(region, heavy)).toBeCloseTo(targetFor(0), 9)
      expect(massOf(region, inner)).toBe(200)
      expect(capState(region).ventedToVoid).toBeCloseTo(300 - targetFor(0), 9)
      const star = feedStar(region, inner)
      idle(region, 3)
      expect(region.bodies.indexOf(star)).toBe(-1)
      expect(capState(region).refusedBy.star.count).toBe(0)
      expect(capState(region).eatenBy.nonCentral.count).toBe(1)
    })
  })

  test('a non-central hole is uncapped under decline: its meals are eaten and nothing is refused', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP, fullRule: 'decline' }, () => {
      const region = makeRegion(8)
      setCap(region, 2500)
      addGroup(region)
      const heavy = addHole(region, 300, 0, 0)
      const inner = addHole(region, 200, 0, 16)
      idle(region, 2)
      expect(massOf(region, heavy)).toBeCloseTo(300, 9)
      const star = feedStar(region, inner)
      idle(region, 3)
      expect(region.bodies.indexOf(star)).toBe(-1)
      expect(capState(region).refusedBy.star.count).toBe(0)
      expect(capState(region).ventedToVoid).toBe(0)
    })
  })

  test('a hole with no star group is uncapped under both rules: no target, no vent, no refusal', () => {
    for (const fullRule of ['vent', 'decline'] as const) {
      withSmbh({ censusHz: CENSUS_EVERY_STEP, fullRule }, () => {
        const region = makeRegion(9)
        setCap(region, 2500)
        const id = addHole(region, 400)
        idle(region, 5)
        expect(massOf(region, id)).toBeCloseTo(400, 9)
        expect(capState(region).ventedToVoid).toBe(0)
        const star = feedStar(region, id)
        idle(region, 3)
        expect(region.bodies.indexOf(star)).toBe(-1)
        expect(capState(region).refusedBy.star.count).toBe(0)
      })
    }
  })

  test('holesMerged fires with central true when the keeper is central and false when a heavier hole sits inside its central radius', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP }, () => {
      const alone = makeRegion(7)
      setCap(alone, 2500)
      addGroup(alone)
      const keepA = addHole(alone, 200, 0, 0)
      const lostA = addHole(alone, 100, 300, 200)
      idle(alone, 2)
      expect(capState(alone).central[keepA]).toBe(true)
      expect(massOf(alone, keepA)).toBeCloseTo(targetFor(0), 9)
      alone.bodies.x[alone.bodies.indexOf(lostA)] = 2
      alone.bodies.y[alone.bodies.indexOf(lostA)] = 0
      const mergedA = idle(alone, 3).flatMap((e) => (e.type === 'holesMerged' ? [e] : []))
      expect(mergedA.length).toBe(1)
      expect(mergedA[0].keepId).toBe(keepA)
      expect(mergedA[0].central).toBe(true)
      expect(mergedA[0].massKeep).toBeCloseTo(targetFor(0), 9)
      expect(mergedA[0].massLost).toBeCloseTo(100, 9)

      const crowded = makeRegion(8)
      setCap(crowded, 2500)
      addGroup(crowded)
      const heavy = addHole(crowded, 300, 0, 0)
      const keepB = addHole(crowded, 200, 0, 16)
      const lostB = addHole(crowded, 100, 300, 200)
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
      addGroup(region)
      const heavy = addHole(region, 300, 0, 0)
      const inner = addHole(region, 200, 0, 16)
      const light = addHole(region, 100, 0, -60)
      addGroup(region, FAR_Y)
      const below = addHole(region, 100, 0, FAR_Y)
      region.step()
      const states = new Uint8Array(region.bodies.count)
      fillHoleStates(region, states)
      expect(states[region.bodies.indexOf(heavy)]).toBe(HOLE_STATE.atCap)
      expect(states[region.bodies.indexOf(inner)]).toBe(HOLE_STATE.nonCentral)
      expect(states[region.bodies.indexOf(light)]).toBe(HOLE_STATE.nonCentral)
      expect(states[region.bodies.indexOf(below)]).toBe(HOLE_STATE.belowTarget)
    })
  })

  test('a merge keeps its full mass in the ledger while fed mass stays at target, under vent and decline', () => {
    for (const fullRule of ['vent', 'decline'] as const) {
      withSmbh({ censusHz: CENSUS_EVERY_STEP, fullRule }, () => {
        const region = makeRegion(7)
        setCap(region, 2500)
        addGroup(region)
        const target = targetFor(0)
        const keep = addHole(region, target, 0, 0)
        const lost = addHole(region, 40, 300, 200)
        idle(region, 2)
        expect(capState(region).central[keep]).toBe(true)
        region.bodies.x[region.bodies.indexOf(lost)] = 2
        region.bodies.y[region.bodies.indexOf(lost)] = 0
        const start = totalWithVented(region)
        idle(region, 3)
        expect(region.bodies.indexOf(lost)).toBe(-1)
        expect(massOf(region, keep)).toBeCloseTo(target + 40, 9)
        expect(mergedOf(region, keep)).toBeCloseTo(40, 9)
        expect(fedOf(region, keep)).toBeCloseTo(target, 9)
        expect(capState(region).ventedToVoid).toBe(0)
        expect(capState(region).mergedMass).toBeCloseTo(40, 9)
        expect(Math.abs(totalWithVented(region) - start)).toBeLessThanOrEqual(1e-9 * start)
      })
    }
  })

  test('under vent only fed excess leaves: a meal on a hole already holding merged mass vents just the fed part', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP, fullRule: 'vent' }, () => {
      const region = makeRegion(7)
      setCap(region, 2500)
      addGroup(region)
      const target = targetFor(0)
      const keep = addHole(region, target, 0, 0)
      const lost = addHole(region, 40, 300, 200)
      idle(region, 2)
      region.bodies.x[region.bodies.indexOf(lost)] = 2
      region.bodies.y[region.bodies.indexOf(lost)] = 0
      idle(region, 3)
      expect(massOf(region, keep)).toBeCloseTo(target + 40, 9)
      feedMeal(region, keep)
      expect(massOf(region, keep)).toBeCloseTo(target + 40, 9)
      expect(mergedOf(region, keep)).toBeCloseTo(40, 9)
      expect(fedOf(region, keep)).toBeCloseTo(target, 9)
      expect(capState(region).ventBy.star).toBeCloseTo(MEAL, 9)
      expect(capState(region).ventBy.holeMerge).toBe(0)
      expect(capState(region).ventedToVoid).toBeCloseTo(MEAL, 9)
    })
  })

  test('under decline a capped central hole refuses a star: both survive and the hole keeps its mass', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP, fullRule: 'decline' }, () => {
      const region = makeRegion()
      setCap(region, 2500)
      addGroup(region)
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

  test('under decline a refusal starts once fed reaches target, even when merged mass pushes the total above it', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP, fullRule: 'decline' }, () => {
      const region = makeRegion(7)
      setCap(region, 2500)
      addGroup(region)
      const target = targetFor(0)
      const keep = addHole(region, target, 0, 0)
      const lost = addHole(region, 40, 300, 200)
      idle(region, 2)
      region.bodies.x[region.bodies.indexOf(lost)] = 2
      region.bodies.y[region.bodies.indexOf(lost)] = 0
      idle(region, 3)
      const star = feedStar(region, keep)
      idle(region, 3)
      expect(region.bodies.indexOf(star)).toBeGreaterThanOrEqual(0)
      expect(massOf(region, keep)).toBeCloseTo(target + 40, 9)
      expect(capState(region).refusedBy.star.count).toBeGreaterThan(0)
    })
  })

  test('under decline a central hole below target still eats, and keeps the overshoot instead of venting it', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP, fullRule: 'decline' }, () => {
      const region = makeRegion()
      setCap(region, 2500)
      addGroup(region)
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

  test('under decline no central hole vents, and a non-central hole keeps its mass', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP, fullRule: 'decline' }, () => {
      const region = makeRegion(8)
      setCap(region, 2500)
      addGroup(region)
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
      addGroup(region)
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

  test('mass is conserved under vent with merges, meals and census vents together', () => {
    withSmbh({ censusHz: CENSUS_EVERY_STEP, fullRule: 'vent' }, () => {
      const region = makeRegion(7)
      setCap(region, 2500)
      addGroup(region)
      const keep = addHole(region, 300, 0, 0)
      const lost = addHole(region, 60, 300, 200)
      const start = totalWithVented(region)
      let added = 0
      idle(region, 2)
      region.bodies.x[region.bodies.indexOf(lost)] = 2
      region.bodies.y[region.bodies.indexOf(lost)] = 0
      for (let k = 0; k < 10; k++) {
        feedStar(region, keep)
        added += MEAL
        idle(region, 6)
      }
      expect(region.bodies.indexOf(lost)).toBe(-1)
      expect(Math.abs(totalWithVented(region) - (start + added))).toBeLessThanOrEqual(1e-9 * (start + added))
      expect(capState(region).mergedMass).toBeCloseTo(60, 9)
    })
  })
})
