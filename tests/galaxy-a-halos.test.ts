import { describe, expect, test } from 'bun:test'
import { capState } from '../src/features/blackHoleJets/state'
import { runCensus } from '../src/features/halos/census'
import { haloStateOf, type HaloRecord } from '../src/features/halos/model'
import type { Region } from '../src/engine/region'
import { Kind } from '../src/sim/bodies'
import { SimHost, type SimHostOptions } from '../src/worker/simHost'

function boxAfterBang(galaxy: 'a' | 'classic', seed = 3): Region {
  const host = new SimHost({ seed, threads: 0, galaxy } as SimHostOptions)
  host.handle({ type: 'command', command: { type: 'bang' } })
  return host.region
}

function clearAll(region: Region): void {
  const { bodies } = region
  for (let i = bodies.count - 1; i >= 0; i--) {
    region.removeBody(i)
  }
  haloStateOf(region).records.length = 0
}

function centreOf(region: Region): { cx: number; cy: number; lowX: number; lowY: number; size: number } {
  const p = region.period()!
  return { cx: p.lowX + p.size / 2, cy: p.lowY + p.size / 2, lowX: p.lowX, lowY: p.lowY, size: p.size }
}

function haloRecord(region: Region, x: number, y: number, M: number, rt: number): HaloRecord {
  const anchorId = region.addBody({ kind: Kind.Halo, x, y, vx: 0, vy: 0, mass: 0 })
  return {
    uid: anchorId,
    anchorId,
    M,
    r_t: rt,
    bornAt: 0,
    mergedFrom: [],
    grainsAbsorbed: 0,
    stellarMass: 0,
    starCount: 0,
    gasMass: 0,
    centralHoleId: -1,
    members: [],
    massRef: M,
  }
}

describe('galaxy A: halo merges', () => {
  test('a pair at 0.45 (r_t,A + r_t,B) merges under A and not under classic', () => {
    const run = (galaxy: 'a' | 'classic'): number => {
      const region = boxAfterBang(galaxy)
      clearAll(region)
      const { cx, cy } = centreOf(region)
      const R = 50
      const host = haloRecord(region, cx, cy, 1000, R)
      const sat = haloRecord(region, cx + 0.45 * 2 * R, cy, 1000, R)
      haloStateOf(region).records.push(host, sat)
      runCensus(region, region.config.dt)
      return haloStateOf(region).records.length
    }
    expect(run('a')).toBe(1)
    expect(run('classic')).toBe(2)
  }, 60_000)

  test('a pair straddling the box seam merges with its anchor at the wrapped barycentre', () => {
    const region = boxAfterBang('a')
    clearAll(region)
    const { lowX, cy, size } = centreOf(region)
    const R = 0.12 * size
    const host = haloRecord(region, lowX + 0.05 * size, cy, 1000, R)
    const sat = haloRecord(region, lowX + 0.95 * size, cy, 1000, R)
    haloStateOf(region).records.push(host, sat)
    runCensus(region, region.config.dt)
    const records = haloStateOf(region).records
    expect(records.length).toBe(1)
    const anchor = region.bodies.indexOf(records[0].anchorId)
    const offset = (((region.bodies.x[anchor] - lowX) % size) + size) % size
    expect(Math.min(offset, size - offset)).toBeLessThan(1e-6 * size)
  }, 60_000)
})

describe('galaxy A: the sticky central title', () => {
  test('a title survives a hole at 0.3 r_t and changes after 3 censuses for a 1.25x heavier rival', () => {
    const region = boxAfterBang('a')
    clearAll(region)
    const { cx, cy } = centreOf(region)
    const R = 100
    haloStateOf(region).records.push(haloRecord(region, cx, cy, 1000, R))
    const incumbent = region.addBody({ kind: Kind.BlackHole, x: cx + 0.1 * R, y: cy, mass: 10 })
    const rival = region.addBody({ kind: Kind.BlackHole, x: cx + 0.6 * R, y: cy, mass: 12.5 })
    const place = (id: number, dx: number): void => {
      const i = region.bodies.indexOf(id)
      region.bodies.x[i] = cx + dx
      region.bodies.y[i] = cy
      region.bodies.vx[i] = 0
      region.bodies.vy[i] = 0
    }
    const nextCensus = (): void => {
      const before = capState(region).centralLog.length
      while (capState(region).centralLog.length === before) {
        region.step()
      }
    }
    nextCensus()
    expect(capState(region).central[incumbent]).toBe(true)
    place(incumbent, 0.3 * R)
    nextCensus()
    expect(capState(region).central[incumbent]).toBe(true)
    place(rival, 0.1 * R)
    nextCensus()
    expect(capState(region).central[incumbent]).toBe(true)
    nextCensus()
    expect(capState(region).central[incumbent]).toBe(true)
    expect(capState(region).central[rival]).toBe(false)
    nextCensus()
    expect(capState(region).central[rival]).toBe(true)
    expect(capState(region).central[incumbent]).toBe(false)
  }, 60_000)
})
