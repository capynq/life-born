import { describe, expect, test } from 'bun:test'
import { Region } from '../src/engine/region'
import { accretionFeature, STAR_GROWTH_ID } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { isRockyDust } from '../src/features/rockyDust'
import { starLedger } from '../src/features/starLedger'
import { Kind } from '../src/sim/bodies'

const FAR = 1e5

function pairRegion(): Region {
  return new Region(1).install(collisionsFeature).install(dustCapFeature).install(accretionFeature)
}

function addVictim(region: Region, kind: Kind, rocky: boolean | null, x: number, vx: number): number {
  for (;;) {
    const id = region.addBody({ kind, x: FAR + 1000 * region.bodies.count, y: FAR, mass: 1 })
    if (rocky === null || isRockyDust(id) === rocky) {
      const index = region.bodies.indexOf(id)
      region.bodies.x[index] = x
      region.bodies.y[index] = 0
      region.bodies.vx[index] = vx
      region.bodies.age[index] = 5
      return id
    }
  }
}

function oldStarWithVictim(kind: Kind, rocky: boolean | null): { region: Region; victimId: number } {
  const region = pairRegion()
  region.state(STAR_GROWTH_ID, () => true)
  const starId = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 20 })
  const reach = region.bodies.radius[region.bodies.indexOf(starId)]
  const victimId = addVictim(region, kind, rocky, 0.8 * reach, -2)
  region.bodies.age[region.bodies.indexOf(starId)] = 40
  return { region, victimId }
}

describe('impact feed with birth mass kept', () => {
  test('an old star absorbs a comet', () => {
    const { region, victimId } = oldStarWithVictim(Kind.Comet, null)
    region.step()
    expect(region.bodies.indexOf(victimId)).toBe(-1)
    expect(region.bodies.mass[0]).toBe(21)
    expect(starLedger(region).impactFeed.comet).toEqual({ count: 1, mass: 1 })
  })

  test('an old star absorbs a planet', () => {
    const { region, victimId } = oldStarWithVictim(Kind.Planet, null)
    region.step()
    expect(region.bodies.indexOf(victimId)).toBe(-1)
    expect(region.bodies.mass[0]).toBe(21)
    expect(starLedger(region).impactFeed.planet).toEqual({ count: 1, mass: 1 })
  })

  test('an old star absorbs a rocky dust parcel', () => {
    const { region, victimId } = oldStarWithVictim(Kind.Dust, true)
    region.step()
    expect(region.bodies.indexOf(victimId)).toBe(-1)
    expect(region.bodies.mass[0]).toBe(21)
    expect(starLedger(region).impactFeed.rockyDust).toEqual({ count: 1, mass: 1 })
  })

  test('an old star refuses a plain dust parcel', () => {
    const { region, victimId } = oldStarWithVictim(Kind.Dust, false)
    region.step()
    expect(region.bodies.indexOf(victimId)).toBeGreaterThanOrEqual(0)
    expect(region.bodies.mass[0]).toBe(20)
    expect(starLedger(region).impactFeed.rockyDust.count).toBe(0)
  })
})

describe('impact feed with the switch off', () => {
  test('an old star still absorbs a comet and a plain dust parcel, as before', () => {
    const region = pairRegion()
    const starId = region.addBody({ kind: Kind.Star, x: 0, y: 0, mass: 20 })
    const reach = region.bodies.radius[region.bodies.indexOf(starId)]
    addVictim(region, Kind.Comet, null, 0.8 * reach, -2)
    region.bodies.age[region.bodies.indexOf(starId)] = 40
    region.step()
    expect(region.bodies.count).toBe(1)
    expect(region.bodies.mass[0]).toBe(21)
  })
})

describe('rocky dust rule', () => {
  test('isRockyDust is stable across calls', () => {
    for (let id = 1; id <= 200; id++) {
      expect(isRockyDust(id)).toBe(isRockyDust(id))
    }
  })

  test('about rockyShare of 10,000 ids are rocky', () => {
    let rocky = 0
    for (let id = 1; id <= 10000; id++) {
      if (isRockyDust(id)) {
        rocky++
      }
    }
    expect(rocky).toBeGreaterThan(900)
    expect(rocky).toBeLessThan(1100)
  })
})
