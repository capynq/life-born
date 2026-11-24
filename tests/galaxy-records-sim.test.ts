import { describe, expect, test } from 'bun:test'
import { GALAXY_RECORDS, GAME_SIM } from '../src/config'
import { Region } from '../src/engine/region'
import { runCensus } from '../src/features/halos/census'
import { runFacts } from '../src/features/halos/facts'
import { addHalo, haloFeature } from '../src/features/halos'
import { haloRecords, haloStateOf, sizeTarget } from '../src/features/halos/model'
import { anchorsOf, NO_OWNER, ownerAt, type HaloAnchors } from '../src/features/halos/owner'
import { galaxyFrame, galaxyRecordsFeature, galaxyRecordState, galaxyRowsOf, liveKeyOf, NO_GALAXY } from '../src/features/galaxyRecords'
import { noteHaloMerge, runGalaxyRecords } from '../src/features/galaxyRecords/census'
import { Kind } from '../src/sim/bodies'
import { SimHost } from '../src/worker/simHost'

function anchors(rows: [number, number, number][]): HaloAnchors {
  return {
    count: rows.length,
    x: Float64Array.from(rows.map((r) => r[0])),
    y: Float64Array.from(rows.map((r) => r[1])),
    rt: Float64Array.from(rows.map((r) => r[2])),
  }
}

function bareRegion(): Region {
  const region = new Region(5, GAME_SIM)
  region.install(haloFeature())
  region.install(galaxyRecordsFeature)
  return region
}

function addStars(region: Region, x: number, y: number, n: number, spread: number, kind: Kind = Kind.Star): number[] {
  const ids: number[] = []
  for (let k = 0; k < n; k++) {
    const t = (2 * Math.PI * k) / n
    ids.push(region.addBody({ kind, x: x + spread * Math.cos(t), y: y + spread * Math.sin(t), mass: 12 }))
  }
  return ids
}

function passAt(region: Region, time: number): void {
  region.epochElapsed = time
  runGalaxyRecords(region)
}

describe('the owner rule', () => {
  test('a point belongs to the halo it sits deepest in, measured in each halo radius', () => {
    const halos = anchors([
      [0, 0, 100],
      [60, 0, 20],
    ])
    expect(ownerAt(halos, 60, 0, 0, 1)).toBe(1)
    expect(ownerAt(halos, 10, 0, 0, 1)).toBe(0)
    expect(ownerAt(halos, 0, 90, 0, 1)).toBe(0)
    expect(ownerAt(halos, 0, 150, 0, 1)).toBe(NO_OWNER)
    expect(ownerAt(halos, 0, 150, 0, 3)).toBe(0)
  })

  test('a tie goes to the older halo, and a halo with no anchor owns nothing', () => {
    expect(ownerAt(anchors([[0, 0, 50], [100, 0, 50]]), 50, 0, 0, 2)).toBe(0)
    expect(ownerAt(anchors([[0, 0, 0], [100, 0, 50]]), 1, 0, 0, 3)).toBe(1)
  })

  test('distances wrap across the box seam', () => {
    const halos = anchors([[490, 0, 50]])
    expect(ownerAt(halos, -495, 0, 0, 1)).toBe(NO_OWNER)
    expect(ownerAt(halos, -495, 0, 1000, 1)).toBe(0)
  })
})

describe('halo facts count each body once', () => {
  test('stars in two overlapping halos are split between them, not counted twice', () => {
    const region = bareRegion()
    const rt = sizeTarget(1500)
    addHalo(region, { x: 0, y: 0, M: 1500 })
    addHalo(region, { x: rt, y: 0, M: 1500 })
    addStars(region, 0.5 * rt, 0, 10, 0.1 * rt)
    runFacts(region)
    const [a, b] = haloRecords(region)
    expect(a.starCount + b.starCount).toBe(10)
    expect(a.stellarMass + b.stellarMass).toBe(120)
  })

  test('a halo by the seam of the box counts the stars across it', () => {
    const host = new SimHost({ seed: 3, threads: 0 })
    host.handle({ type: 'command', command: { type: 'bang' } })
    host.region.step()
    const { region } = host
    for (let i = region.bodies.count - 1; i >= 0; i--) {
      region.removeBody(i)
    }
    haloStateOf(region).records.length = 0
    const p = region.period()!
    const y = p.lowY + 0.5 * p.size
    addHalo(region, { x: p.lowX + 0.01 * p.size, y, M: 1500 })
    region.addBody({ kind: Kind.Star, x: p.lowX + 0.995 * p.size, y, mass: 12 })
    runFacts(region)
    runGalaxyRecords(region)
    expect(haloRecords(region)[0].starCount).toBe(1)
    expect(galaxyRecordState(region).records[0].stars).toBe(1)
    const solver = region.solver as { dispose?: () => void }
    solver.dispose?.()
  }, 60_000)
})

describe('galaxy records', () => {
  test('each halo has one record keyed by its uid, and each stellar body sits in at most one', () => {
    const region = bareRegion()
    const rt = sizeTarget(1500)
    const a = addHalo(region, { x: 0, y: 0, M: 1500 })
    const b = addHalo(region, { x: 1.5 * rt, y: 0, M: 1500 })
    addStars(region, 0, 0, 20, 0.3 * rt)
    addStars(region, 1.5 * rt, 0, 15, 0.3 * rt)
    addStars(region, 0.75 * rt, 0, 6, 0.05 * rt, Kind.WhiteDwarf)
    addStars(region, 0, 0, 1, 0.01 * rt, Kind.BlackHole)
    addStars(region, 20 * rt, 0, 5, 0.1 * rt)
    passAt(region, 100)
    const records = galaxyRecordState(region).records
    expect(records.map((rec) => rec.key)).toEqual([a, b])
    expect(records[0].stars).toBe(20)
    expect(records[1].stars).toBe(15)
    expect(records[0].remnants + records[1].remnants).toBe(6)
    expect(records[0].holes).toBe(1)
    const seen = new Set<number>()
    for (const rec of records) {
      expect(rec.members).toEqual([...rec.members].sort((p, q) => p - q))
      for (const id of rec.members) {
        expect(seen.has(id)).toBe(false)
        seen.add(id)
      }
    }
    expect(seen.size).toBe(20 + 15 + 6 + 1)
  })

  test('a record is established after holding minStars stars for holdSeconds, and big at bigStars', () => {
    const region = bareRegion()
    region.epochElapsed = 50
    addHalo(region, { x: 0, y: 0, M: 1500 })
    const rt = sizeTarget(1500)
    passAt(region, 52)
    const rec = galaxyRecordState(region).records[0]
    expect(rec.since).toBe(-1)
    const first = addStars(region, 0, 0, GALAXY_RECORDS.minStars, 0.2 * rt)
    passAt(region, 54)
    expect(rec.since).toBe(54)
    passAt(region, 54 + GALAXY_RECORDS.holdSeconds - 2)
    expect(rec.establishedAt).toBe(-1)
    passAt(region, 54 + GALAXY_RECORDS.holdSeconds)
    expect(rec.establishedAt).toBe(54 + GALAXY_RECORDS.holdSeconds)
    expect(rec.bigAt).toBe(-1)
    addStars(region, 0, 0, GALAXY_RECORDS.bigStars - GALAXY_RECORDS.minStars, 0.4 * rt)
    passAt(region, 100)
    expect(rec.bigAt).toBe(100)
    expect(rec.peakStars).toBe(GALAXY_RECORDS.bigStars)
    for (const id of first) {
      region.removeBody(region.bodies.indexOf(id))
    }
    passAt(region, 102)
    expect(rec.stars).toBe(GALAXY_RECORDS.bigStars - GALAXY_RECORDS.minStars)
    expect(rec.peakStars).toBe(GALAXY_RECORDS.bigStars)
    expect(rec.establishedAt).toBe(54 + GALAXY_RECORDS.holdSeconds)
  })

  test('stars already there when a record first appears count from the halo birth', () => {
    const region = bareRegion()
    region.epochElapsed = 10
    addHalo(region, { x: 0, y: 0, M: 1500 })
    addStars(region, 0, 0, GALAXY_RECORDS.minStars, 0.2 * sizeTarget(1500))
    passAt(region, 400)
    const rec = galaxyRecordState(region).records[0]
    expect(rec.since).toBe(10)
    expect(rec.establishedAt).toBe(400)
  })

  test('a halo merger ends the lighter record, and its key follows the survivor', () => {
    const region = bareRegion()
    const rt = sizeTarget(1500)
    const heavy = addHalo(region, { x: 0, y: 0, M: 1600 })
    const light = addHalo(region, { x: 0.45 * 2 * rt, y: 0, M: 1400 })
    addStars(region, 0.45 * 2 * rt, 0, 14, 0.1 * rt)
    passAt(region, 20)
    expect(galaxyRecordState(region).records.length).toBe(2)
    runCensus(region, region.config.dt)
    const state = galaxyRecordState(region)
    expect(haloRecords(region).length).toBe(1)
    expect(state.records.map((rec) => rec.key)).toEqual([heavy])
    expect(state.records[0].mergedFrom).toEqual([{ key: light, time: 20, stars: 14, peakStars: 14 }])
    expect(liveKeyOf(state, light)).toBe(heavy)
    expect(liveKeyOf(state, heavy)).toBe(heavy)
    expect(liveKeyOf(state, 999)).toBe(NO_GALAXY)
  })

  test('a chain of mergers resolves to the last survivor', () => {
    const region = bareRegion()
    const a = addHalo(region, { x: 0, y: 0, M: 1500 })
    const b = addHalo(region, { x: 5000, y: 0, M: 1500 })
    const c = addHalo(region, { x: 10000, y: 0, M: 1500 })
    passAt(region, 2)
    noteHaloMerge(region, b, a)
    noteHaloMerge(region, c, b)
    const state = galaxyRecordState(region)
    expect(state.records.map((rec) => rec.key)).toEqual([c])
    expect(liveKeyOf(state, a)).toBe(c)
    expect(state.records[0].mergedFrom.map((m) => m.key)).toEqual([b])
  })

  test('a halo that merged before its record existed points the lost keys at itself', () => {
    const region = bareRegion()
    const keep = addHalo(region, { x: 0, y: 0, M: 1500 })
    const halo = haloRecords(region)[0]
    halo.mergedFrom.push({ uid: 41, time: 5, mass: 300 }, { uid: 42, time: 6, mass: 200 })
    galaxyRecordState(region).successor[42] = NO_GALAXY
    passAt(region, 8)
    const state = galaxyRecordState(region)
    expect(liveKeyOf(state, 41)).toBe(keep)
    expect(state.successor[42]).toBe(NO_GALAXY)
    expect(state.records[0].mergedFrom).toEqual([])
  })

  test('the frame ships one row per record', () => {
    const region = bareRegion()
    addHalo(region, { x: 0, y: 0, M: 1500 })
    addStars(region, 0, 0, 13, 50)
    passAt(region, 300)
    const rows = galaxyRowsOf(galaxyFrame(region))
    const rec = galaxyRecordState(region).records[0]
    expect(rows).toEqual([{ key: rec.key, stars: 13, remnants: 0, holes: 0, stellarMass: 156, peakStars: 13, establishedAt: 300, bigAt: -1 }])
  })

  test('records need no halos: a region without them keeps an empty list', () => {
    const region = new Region(5, GAME_SIM)
    region.install(galaxyRecordsFeature)
    passAt(region, 10)
    expect(galaxyRecordState(region).records).toEqual([])
    expect(anchorsOf(region, []).count).toBe(0)
  })
})
