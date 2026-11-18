import { describe, expect, test } from 'bun:test'
import { STAR_GROWTH } from '../src/config'
import { Region } from '../src/engine/region'
import { accretionFeature, STAR_GROWTH_ID } from '../src/features/accretion'
import { collisionsFeature } from '../src/features/collisions'
import { dustCapFeature } from '../src/features/dustCap'
import { Kind } from '../src/sim/bodies'

function pairRegion(): Region {
  return new Region(1).install(collisionsFeature).install(dustCapFeature).install(accretionFeature)
}

function withConfig(patch: Partial<typeof STAR_GROWTH>, run: () => void): void {
  const saved = { ...STAR_GROWTH }
  Object.assign(STAR_GROWTH, patch)
  try {
    run()
  } finally {
    Object.assign(STAR_GROWTH, saved)
  }
}

function crossing(region: Region, hostKind: Kind, hostMass: number, hostAge: number): void {
  const host = region.addBody({ kind: hostKind, x: 0, y: 0, mass: hostMass })
  const reach = region.bodies.radius[region.bodies.indexOf(host)]
  region.addBody({ kind: Kind.Dust, x: 0.8 * reach, y: 0, vx: -2, mass: 1 })
  region.bodies.age[0] = hostAge
  region.bodies.age[1] = 5
}

describe('star growth switch', () => {
  test('an old star refuses dust when birth mass is kept: both survive, mass unchanged', () => {
    const region = pairRegion()
    region.state(STAR_GROWTH_ID, () => true)
    crossing(region, Kind.Star, 20, 40)
    withConfig({ protostarAge: 30 }, () => {
      region.step()
    })
    expect(region.bodies.count).toBe(2)
    expect(region.bodies.kind[0]).toBe(Kind.Star)
    expect(region.bodies.kind[1]).toBe(Kind.Dust)
    expect(region.bodies.mass[0]).toBe(20)
    expect(region.bodies.mass[1]).toBe(1)
  })

  test('a protostar still absorbs dust when birth mass is kept', () => {
    const region = pairRegion()
    region.state(STAR_GROWTH_ID, () => true)
    crossing(region, Kind.Star, 20, 10)
    region.step()
    expect(region.bodies.count).toBe(1)
    expect(region.bodies.kind[0]).toBe(Kind.Star)
    expect(region.bodies.mass[0]).toBe(21)
  })

  test('with the switch off an old star still absorbs dust, as before', () => {
    const region = pairRegion()
    crossing(region, Kind.Star, 20, 40)
    region.step()
    expect(region.bodies.count).toBe(1)
    expect(region.bodies.mass[0]).toBe(21)
  })

  test('compactAccretes false blocks a neutron star absorbing dust', () => {
    const region = pairRegion()
    crossing(region, Kind.NeutronStar, 4.2, 40)
    withConfig({ compactAccretes: false }, () => {
      region.step()
    })
    expect(region.bodies.count).toBe(2)
    expect(region.bodies.kind[0]).toBe(Kind.NeutronStar)
    expect(region.bodies.mass[0]).toBe(4.2)
    expect(region.bodies.mass[1]).toBe(1)
  })

  test('compactAccretes true lets a neutron star absorb dust', () => {
    const region = pairRegion()
    crossing(region, Kind.NeutronStar, 4.2, 40)
    region.step()
    expect(region.bodies.count).toBe(1)
    expect(region.bodies.mass[0]).toBe(5.2)
  })

  test('compactAccretes false blocks a white dwarf absorbing dust', () => {
    const region = pairRegion()
    crossing(region, Kind.WhiteDwarf, 2, 40)
    withConfig({ compactAccretes: false }, () => {
      region.step()
    })
    expect(region.bodies.count).toBe(2)
    expect(region.bodies.mass[0]).toBe(2)
  })
})
