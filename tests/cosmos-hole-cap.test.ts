import { describe, expect, test } from 'bun:test'
import { SMBH } from '../src/config'
import type { Region } from '../src/engine/region'
import { capState, hotHeld, noteMergedHole, ventSurplus } from '../src/features/blackHoleJets'
import { addHalo } from '../src/features/halos'
import { runCensus } from '../src/features/halos/census'
import { haloRecords, truePotential } from '../src/features/halos/model'
import { Kind } from '../src/sim/bodies'
import { createGameRegion } from '../src/worker/simHost'

function regionOf(): Region {
  return createGameRegion(3, { threads: 0 })
}

function hole(region: Region, mass: number, central: boolean, target?: number): number {
  const id = region.addBody({ kind: Kind.BlackHole, x: 0, y: 0, vx: 0, vy: 0, mass })
  capState(region).central[id] = central
  if (target !== undefined) {
    capState(region).targets[id] = target
  }
  return id
}

function massOf(region: Region, id: number): number {
  return region.bodies.mass[region.bodies.indexOf(id)]
}

function swallowNewborn(region: Region, keepId: number, newborn: number): void {
  const keep = region.bodies.indexOf(keepId)
  noteMergedHole(region, keepId, -1, newborn)
  region.bodies.mass[keep] += newborn
  ventSurplus(region, keepId, 'stellarHole', newborn)
}

describe('the hole cap in the expanding box', () => {
  test('a hole birth merged into a full central hole counts against its cap and goes to the hot halo', () => {
    const box = regionOf()
    const central = hole(box, 300, true, 300)
    swallowNewborn(box, central, 200)
    expect(massOf(box, central)).toBeCloseTo(300, 9)
    expect(hotHeld(box)).toBeCloseTo(200, 9)
  })

  test('a non-central hole in the box holds no more than the floor', () => {
    const box = regionOf()
    const wanderer = hole(box, 400, false)
    ventSurplus(box, wanderer, 'census', 0)
    expect(massOf(box, wanderer)).toBeCloseTo(SMBH.floorMass, 9)
    expect(hotHeld(box)).toBeCloseTo(400 - SMBH.floorMass, 9)
  })

  test('a hole the census has not placed yet is left alone', () => {
    const box = regionOf()
    const id = box.addBody({ kind: Kind.BlackHole, x: 0, y: 0, vx: 0, vy: 0, mass: 400 })
    ventSurplus(box, id, 'census', 0)
    expect(massOf(box, id)).toBe(400)
  })
})

describe('deeper halos in the expanding box', () => {
  function census(): { region: Region; grain: number; uid: number } {
    const region = createGameRegion(4, { threads: 0 })
    const uid = addHalo(region, { x: 0, y: 0, M: 6000 })
    const rec = haloRecords(region)[0]
    const G = region.config.G
    const r = 0.5 * rec.r_t
    const depth = (-G * rec.M) / rec.r_t
    const speed = Math.sqrt(2 * (0.5 * depth - truePotential(rec.M, rec.r_t, r, G)))
    const grain = region.addBody({ kind: Kind.DarkMatter, x: r, y: 0, vx: 0, vy: speed, mass: 15 })
    return { region, grain, uid }
  }

  test('a grain bound to a halo but above its old capture depth joins the halo', () => {
    const { region, grain } = census()
    runCensus(region, 10)
    runCensus(region, 10)
    const rec = haloRecords(region)[0]
    expect(rec.members.includes(grain) || region.bodies.indexOf(grain) < 0).toBe(true)
  })
})
