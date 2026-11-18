import { describe, expect, test } from 'bun:test'
import { GAME_SIM } from '../src/config'
import { Region } from '../src/engine/region'
import { runCensus, runFacts } from '../src/features/halos/census'
import { addHalo, haloFeature } from '../src/features/halos'
import { haloRecords, potentialAt } from '../src/features/halos/model'
import { Kind } from '../src/sim/bodies'
import { Rng } from '../src/sim/rng'
import { bodyStateHash } from '../src/sim/stateHash'

const G = GAME_SIM.G

function world(seed: number, withHalos: boolean): Region {
  const region = new Region(seed, GAME_SIM)
  if (withHalos) {
    region.install(haloFeature())
  }
  const rng = new Rng(seed + 7)
  for (let k = 0; k < 200; k++) {
    region.addBody({ kind: Kind.DarkMatter, x: rng.range(-1000, 1000), y: rng.range(-1000, 1000), mass: 15 })
  }
  for (let k = 0; k < 60; k++) {
    const r = 10 * Math.sqrt(rng.next())
    const t = 2 * Math.PI * rng.next()
    region.addBody({ kind: Kind.DarkMatter, x: r * Math.cos(t), y: r * Math.sin(t), mass: 15 })
  }
  for (let k = 0; k < 20; k++) {
    region.addBody({
      kind: Kind.Star,
      x: rng.range(-300, 300),
      y: rng.range(-300, 300),
      vx: 0.2 * rng.gaussian(),
      vy: 0.2 * rng.gaussian(),
      mass: 12,
    })
  }
  return region
}

function totals(region: Region): { mass: number; px: number; py: number; abs: number } {
  const { bodies } = region
  let mass = 0
  let px = 0
  let py = 0
  let abs = 0
  for (let i = 0; i < bodies.count; i++) {
    const m = bodies.mass[i]
    mass += m
    px += m * bodies.vx[i]
    py += m * bodies.vy[i]
    abs += m * Math.hypot(bodies.vx[i], bodies.vy[i])
  }
  for (const rec of haloRecords(region)) {
    const a = bodies.indexOf(rec.anchorId)
    mass += rec.M
    px += rec.M * bodies.vx[a]
    py += rec.M * bodies.vy[a]
    abs += rec.M * Math.hypot(bodies.vx[a], bodies.vy[a])
  }
  return { mass, px, py, abs }
}

function starEnergy(region: Region): number {
  const { bodies } = region
  const records = haloRecords(region)
  let total = 0
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.Star) {
      continue
    }
    let e = 0.5 * (bodies.vx[i] * bodies.vx[i] + bodies.vy[i] * bodies.vy[i])
    for (const rec of records) {
      const a = bodies.indexOf(rec.anchorId)
      const r = Math.hypot(bodies.x[i] - bodies.x[a], bodies.y[i] - bodies.y[a])
      if (r > 0) {
        e += potentialAt(rec.M, rec.r_t, r, G)
      }
    }
    total += bodies.mass[i] * e
  }
  return total
}

describe('halo sim', () => {
  test('momentum is conserved to 1e-9 relative over 2,000 steps', () => {
    const region = world(11, true)
    addHalo(region, { x: -800, y: 0, M: 600 })
    addHalo(region, { x: 800, y: 300, M: 400 })
    const before = totals(region)
    for (let step = 0; step < 2000; step++) {
      region.step()
    }
    const after = totals(region)
    expect(Math.abs(after.px - before.px) / before.abs).toBeLessThan(1e-9)
    expect(Math.abs(after.py - before.py) / before.abs).toBeLessThan(1e-9)
  }, 120_000)

  test('mass is exact across drain and merge', () => {
    const region = world(12, true)
    addHalo(region, { x: -800, y: 0, M: 600 })
    addHalo(region, { x: -790, y: 0, M: 600 })
    const before = totals(region).mass
    for (let step = 0; step < 1500; step++) {
      region.step()
    }
    const after = totals(region).mass
    expect(Math.abs(after - before) / before).toBeLessThan(1e-12)
    const drained = haloRecords(region).reduce((sum, rec) => sum + rec.grainsAbsorbed, 0)
    expect(drained).toBeGreaterThan(0)
  }, 120_000)

  test('star energy changes by under 2% across a merge step', () => {
    const region = new Region(3, GAME_SIM)
    region.install(haloFeature())
    const rng = new Rng(3)
    for (let k = 0; k < 12; k++) {
      const r = 40 + 40 * rng.next()
      const t = 2 * Math.PI * rng.next()
      region.addBody({ kind: Kind.Star, x: r * Math.cos(t), y: r * Math.sin(t), mass: 12 })
    }
    addHalo(region, { x: -1, y: 0, M: 1000 })
    addHalo(region, { x: 1, y: 0, M: 1000 })
    const e0 = starEnergy(region)
    runCensus(region, region.config.dt)
    expect(haloRecords(region).length).toBe(1)
    const e1 = starEnergy(region)
    expect(Math.abs(e1 - e0) / Math.abs(e0)).toBeLessThan(0.02)
  })

  test('a bound pair sinks and merges, while a fast fly-by does not', () => {
    const bound = new Region(4, GAME_SIM)
    bound.install(haloFeature())
    addHalo(bound, { x: -100, y: 0, M: 1000 })
    addHalo(bound, { x: 100, y: 0, M: 1000 })
    for (let step = 0; step < 4000 && haloRecords(bound).length === 2; step++) {
      bound.step()
    }
    expect(haloRecords(bound).length).toBe(1)

    const flyby = new Region(5, GAME_SIM)
    flyby.install(haloFeature())
    addHalo(flyby, { x: -200, y: 120, vx: 50, M: 1000 })
    addHalo(flyby, { x: 200, y: -120, vx: -50, M: 1000 })
    for (let step = 0; step < 1500; step++) {
      flyby.step()
    }
    expect(haloRecords(flyby).length).toBe(2)
  }, 120_000)

  test('a snapshot taken mid-drain continues to an identical hash', () => {
    const source = world(13, true)
    let guard = 0
    while (!haloRecords(source).some((rec) => rec.M > 0 && rec.members.length > 0) && guard++ < 6000) {
      source.step()
    }
    expect(haloRecords(source).some((rec) => rec.M > 0 && rec.members.length > 0)).toBe(true)
    const copy = world(13, true)
    copy.restore(source.snapshot())
    for (let step = 0; step < 900; step++) {
      source.step()
      copy.step()
    }
    expect(bodyStateHash(copy.bodies)).toBe(bodyStateHash(source.bodies))
  }, 120_000)

  test('centralHoleId is -1 when no hole sits in the central radius, and the hole id when one does', () => {
    const region = new Region(14, GAME_SIM)
    region.install(haloFeature())
    const hole = region.addBody({ kind: Kind.BlackHole, x: 0, y: 0, vx: 0, vy: 0, mass: 50 })
    addHalo(region, { x: 0, y: 0, M: 600 })
    const rec = haloRecords(region)[0]
    runFacts(region)
    expect(rec.centralHoleId).toBe(hole)

    const empty = new Region(15, GAME_SIM)
    empty.install(haloFeature())
    addHalo(empty, { x: 0, y: 0, M: 600 })
    runFacts(empty)
    expect(haloRecords(empty)[0].centralHoleId).toBe(-1)
  })

  test('the rng state matches a halos-off run at the same step', () => {
    const on = world(14, true)
    const off = world(14, false)
    for (let step = 0; step < 600; step++) {
      on.step()
      off.step()
    }
    expect(on.rng.getState()).toEqual(off.rng.getState())
  }, 120_000)

  test('two runs give the same hash', () => {
    const runA = world(15, true)
    const runB = world(15, true)
    for (let step = 0; step < 900; step++) {
      runA.step()
      runB.step()
    }
    expect(bodyStateHash(runA.bodies)).toBe(bodyStateHash(runB.bodies))
    expect(haloRecords(runA).length).toBe(haloRecords(runB).length)
  }, 120_000)
})
