import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import type { GalaxySource } from '../src/galaxies/cluster'
import { GalaxyTracker, type GalaxyEvent } from '../src/galaxies/tracker'
import { haloHintsOf, haloRowsOf, nearestHalo, type HaloHint } from '../src/galaxies/haloRows'
import { HALOS } from '../src/config'
import { identityOf } from '../src/galaxies/names'

const SEED = 7
const STARS = 48
const HOLE_A = 1000
const HOLE_B = 1001

function mulberry32(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function clusterSource(): GalaxySource {
  const rand = mulberry32(99)
  const n = STARS + 2
  const id = new Float64Array(n)
  const kind = new Uint8Array(n)
  const x = new Float64Array(n)
  const y = new Float64Array(n)
  const mass = new Float32Array(n)
  for (let i = 0; i < STARS; i++) {
    id[i] = i + 1
    kind[i] = Kind.Star
    const a = rand() * Math.PI * 2
    const r = 4 + rand() * 22
    x[i] = 200 + Math.cos(a) * r
    y[i] = 200 + Math.sin(a) * r
    mass[i] = 1
  }
  id[STARS] = HOLE_A
  kind[STARS] = Kind.BlackHole
  x[STARS] = 200 - 6
  y[STARS] = 200
  mass[STARS] = 900
  id[STARS + 1] = HOLE_B
  kind[STARS + 1] = Kind.BlackHole
  x[STARS + 1] = 200 + 6
  y[STARS + 1] = 200
  mass[STARS + 1] = 800
  return {
    count: n,
    id,
    kind,
    x,
    y,
    vx: new Float32Array(n),
    vy: new Float32Array(n),
    mass,
    age: new Float32Array(n),
  }
}

function halfOf(first: boolean): number[] {
  const out: number[] = []
  for (let i = 0; i < STARS; i++) {
    if (first ? i % 2 === 0 : i % 2 === 1) {
      out.push(i)
    }
  }
  out.push(first ? STARS : STARS + 1)
  return out
}

interface Run {
  events: GalaxyEvent[]
  names: string[]
  uids: number[]
}

function driveSequence(runs: number, halos: readonly HaloHint[] | undefined, rewindAt?: number): { tracker: GalaxyTracker; runs: Run[] } {
  const source = clusterSource()
  const tracker = new GalaxyTracker(SEED)
  const out: Run[] = []
  let clock = 0
  for (let k = 0; k < runs; k++) {
    const groups = [halfOf(k % 2 === 0)]
    ;(tracker as unknown as { finder: unknown }).finder = { linkLength: 0, find: () => groups }
    clock += 2000
    const time = rewindAt !== undefined && k === rewindAt ? 1 : k + 1
    const events = tracker.observe(source, time, clock, halos ?? []) ?? []
    out.push({ events, names: tracker.list.map((g) => g.name), uids: tracker.list.map((g) => g.uid) })
  }
  return { tracker, runs: out }
}

const HALO: HaloHint = { uid: 42, x: 200, y: 200, rs: 40 }

describe('halo identity hint', () => {
  test('without halo rows the flapping sequence names the galaxy by a different hole each run', () => {
    const { runs } = driveSequence(10, undefined)
    const distinct = new Set(runs.map((r) => r.names[0]))
    expect(distinct.size).toBeGreaterThanOrEqual(2)
  })

  test('with a halo covering the cluster every run carries one name', () => {
    const { runs } = driveSequence(10, [HALO])
    const distinct = new Set(runs.map((r) => r.names[0]))
    expect(distinct.size).toBe(1)
  })

  test('the halo name is the galaxy name it reports, and the covering halo maps to the galaxy', () => {
    const { tracker, runs } = driveSequence(4, [HALO])
    const galaxy = tracker.list[0]
    expect(tracker.haloName(HALO.uid)).toBe(galaxy.name)
    expect(tracker.coveringHalo(galaxy.uid)).toBe(HALO.uid)
    expect(runs[3].names[0]).toBe(galaxy.name)
  })

  test('a galaxy that already has a name keeps it when a halo first covers it', () => {
    const source = clusterSource()
    const tracker = new GalaxyTracker(SEED)
    const groups = [halfOf(true)]
    ;(tracker as unknown as { finder: unknown }).finder = { linkLength: 0, find: () => groups }
    tracker.observe(source, 1, 2000)
    const before = tracker.list[0].name
    tracker.observe(source, 2, 4000, [HALO])
    expect(tracker.list[0].name).toBe(before)
    expect(tracker.haloName(HALO.uid)).toBe(before)
  })

  test('a rewind forgets the halo names', () => {
    const { tracker } = driveSequence(4, [HALO], 2)
    expect(tracker.rewinds).toBe(1)
    expect(tracker.list.length).toBeGreaterThan(0)
    expect(tracker.haloName(HALO.uid)).toBe(tracker.list[0].name)
    const fresh = new GalaxyTracker(SEED)
    expect(fresh.haloName(HALO.uid)).toBeUndefined()
  })

  test('empty rows take exactly the old path: same events and names as passing nothing', () => {
    const plain = driveSequence(8, undefined)
    const empty = driveSequence(8, [])
    expect(empty.runs).toEqual(plain.runs)
  })

  test('only the largest cluster in a halo takes its name; the other keeps its own hole identity', () => {
    const source = clusterSource()
    const tracker = new GalaxyTracker(SEED)
    const groups = [halfOf(true), halfOf(false)]
    ;(tracker as unknown as { finder: unknown }).finder = { linkLength: 0, find: () => groups }
    tracker.observe(source, 1, 2000, [HALO])
    expect(tracker.list.length).toBe(2)
    const [first, second] = tracker.list
    expect(tracker.haloName(HALO.uid)).toBe(first.name)
    expect(second.name).toBe(identityOf(SEED, HOLE_B).name)
    expect(second.name).not.toBe(first.name)
  })

  test('a halo has no name until a galaxy covers it', () => {
    const source = clusterSource()
    const tracker = new GalaxyTracker(SEED)
    const groups = [halfOf(true)]
    ;(tracker as unknown as { finder: unknown }).finder = { linkLength: 0, find: () => groups }
    const far: HaloHint = { uid: 44, x: 900, y: 900, rs: 40 }
    tracker.observe(source, 1, 2000, [far])
    expect(tracker.haloName(far.uid)).toBeUndefined()
    expect(tracker.haloName(HALO.uid)).toBeUndefined()
  })

  test('a halo that does not cover the cluster leaves its names alone', () => {
    const far: HaloHint = { uid: 43, x: 900, y: 900, rs: 40 }
    const plain = driveSequence(6, undefined)
    const distant = driveSequence(6, [far])
    expect(distant.runs.map((r) => r.names)).toEqual(plain.runs.map((r) => r.names))
  })
})

describe('halo row parsing', () => {
  test('rows of eight parse in column order and r_s is r_t over the concentration', () => {
    const rows = new Float32Array([7, 3, 10, -4, 5000, 120, 800, 9, 8, 4, 20, 30, 100, 600, 1, 2])
    const parsed = haloRowsOf(rows)
    expect(parsed.length).toBe(2)
    expect(parsed[0]).toEqual({ uid: 7, anchorId: 3, x: 10, y: -4, mass: 5000, rt: 120, stellarMass: 800, centralHoleId: 9 })
    const hints = haloHintsOf(parsed)
    expect(hints[0].rs).toBeCloseTo(120 / HALOS.concentration, 6)
  })

  test('absent rows parse to nothing, and the nearest covering halo wins with a stable tie-break', () => {
    expect(haloRowsOf(undefined)).toEqual([])
    expect(haloRowsOf(new Float32Array(0))).toEqual([])
    const hints: HaloHint[] = [
      { uid: 5, x: 0, y: 0, rs: 10 },
      { uid: 2, x: 3, y: 0, rs: 10 },
    ]
    expect(nearestHalo(1, 0, hints)?.uid).toBe(5)
    expect(nearestHalo(50, 0, hints)).toBeUndefined()
  })
})
