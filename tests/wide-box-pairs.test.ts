import { afterEach, describe, expect, test } from 'bun:test'
import { ACCRETION } from '../src/config'
import { Region } from '../src/engine/region'
import { collisionsFeature, contactPairs } from '../src/features/collisions'
import { Bodies, Kind } from '../src/sim/bodies'
import { pairsWithin } from '../src/sim/neighbors'
import type { Period } from '../src/sim/period'
import { Rng } from '../src/sim/rng'
import { SWEEP_MAX_CELLS } from '../src/sim/spatialHashSweep'

const CONTACT_CELL = 16
const WIDE_SIZE = CONTACT_CELL * (SWEEP_MAX_CELLS + 1)
const WIDE_CONTACT: Period = { size: WIDE_SIZE, lowX: -WIDE_SIZE / 2, lowY: -WIDE_SIZE / 2 }
const WIDE_WITHIN = 24
const WIDE_WITHIN_PERIOD: Period = { size: WIDE_WITHIN * (SWEEP_MAX_CELLS + 1), lowX: 0, lowY: 0 }
const NARROW: Period = { size: 524_288, lowX: -262_144, lowY: -262_144 }

function ringDistance(a: number, b: number, size: number): number {
  const d = a - b
  return Math.abs(d - size * Math.round(d / size))
}

function wrappedInside(b: Bodies, i: number, j: number, size: number, reach: number): boolean {
  return Math.hypot(ringDistance(b.x[i], b.x[j], size), ringDistance(b.y[i], b.y[j], size)) < reach
}

function seamSpots(period: Period): number[][] {
  const lo = [period.lowX, period.lowY]
  const hi = [period.lowX + period.size, period.lowY + period.size]
  const spots: number[][] = []
  for (const x of [lo[0], hi[0]]) {
    for (const y of [lo[1], hi[1], 0]) {
      spots.push([x, y])
    }
  }
  spots.push([0, lo[1]], [0, hi[1]])
  return spots
}

function wrapInto(v: number, low: number, size: number): number {
  let r = (v - low) % size
  if (r < 0) {
    r += size
  }
  return low + r
}

/* Half the bodies are stored one or two periods out, as images of where they sit in the box. */
function imageShift(rng: Rng, size: number): number {
  const turn = rng.next()
  return turn < 0.5 ? 0 : (turn < 0.75 ? 1 : -1) * size * (rng.next() < 0.5 ? 1 : 2)
}

function crowdSeams(b: Bodies, period: Period, rng: Rng, kinds: Kind[], radiusOf: (k: number) => number): void {
  let k = 0
  for (const [sx, sy] of seamSpots(period)) {
    for (let n = 0; n < 40; n++) {
      b.add({
        kind: kinds[k % kinds.length],
        x: wrapInto(sx + rng.range(-20, 20), period.lowX, period.size) + imageShift(rng, period.size),
        y: wrapInto(sy + rng.range(-20, 20), period.lowY, period.size) + imageShift(rng, period.size),
        mass: 1,
        radius: radiusOf(k),
      })
      k++
    }
  }
  for (let n = 0; n < 200; n++) {
    b.add({
      kind: kinds[k % kinds.length],
      x: rng.range(period.lowX, period.lowX + period.size) + imageShift(rng, period.size),
      y: rng.range(period.lowY, period.lowY + period.size) + imageShift(rng, period.size),
      mass: 1,
      radius: radiusOf(k),
    })
    k++
  }
}

function periodicRegion(period: Period): Region {
  const region = new Region(1).install(collisionsFeature)
  region.period = () => period
  return region
}

function orderedIds(pairs: ArrayLike<number>): string[] {
  const out: string[] = []
  for (let k = 0; k < pairs.length; k += 2) {
    out.push(`${Math.min(pairs[k], pairs[k + 1])},${Math.max(pairs[k], pairs[k + 1])}`)
  }
  return out.sort()
}

/* Stars count as touching only inside starHitScale of their radius sum; every other pair at its radius sum. */
function contactReach(b: Bodies, i: number, j: number): number {
  const sum = b.radius[i] + b.radius[j]
  return b.kind[i] === Kind.Star && b.kind[j] === Kind.Star ? ACCRETION.starHitScale * sum : sum
}

function bruteContacts(b: Bodies, size: number, keep: (i: number, j: number) => boolean): string[] {
  const out: number[] = []
  for (let i = 0; i < b.count; i++) {
    for (let j = i + 1; j < b.count; j++) {
      if (keep(i, j) && wrappedInside(b, i, j, size, contactReach(b, i, j))) {
        out.push(b.id[i], b.id[j])
      }
    }
  }
  return orderedIds(out)
}

function crowdedRegion(period: Period): Region {
  const region = periodicRegion(period)
  const rng = new Rng(11)
  crowdSeams(region.bodies, period, rng, [Kind.Star, Kind.Planet, Kind.Dust, Kind.Comet], (k) => (k % 9 === 0 ? 30 : rng.range(0.5, 6)))
  return region
}

const savedDustDust = ACCRETION.dustDust

function setDustDust(mode: 'merge' | 'none'): void {
  Object.assign(ACCRETION, { dustDust: mode })
}

afterEach(() => {
  setDustDust(savedDustDust)
})

describe('periodic boxes wider than the sweep takes', () => {
  test('the wide boxes are really past sweep_max_cells cells and the narrow one is not', () => {
    expect(Math.floor(WIDE_CONTACT.size / CONTACT_CELL)).toBeGreaterThan(SWEEP_MAX_CELLS)
    expect(Math.floor(WIDE_WITHIN_PERIOD.size / WIDE_WITHIN)).toBeGreaterThan(SWEEP_MAX_CELLS)
    expect(Math.floor(NARROW.size / CONTACT_CELL)).toBeLessThanOrEqual(SWEEP_MAX_CELLS)
  })

  for (const [name, period] of [['wide', WIDE_CONTACT], ['narrow control', NARROW]] as const) {
    test(`contactPairs with dust merging matches a brute-force wrapped check (${name})`, () => {
      setDustDust('merge')
      const region = crowdedRegion(period)
      const b = region.bodies
      const expected = bruteContacts(b, period.size, () => true)
      expect(expected.length).toBeGreaterThan(20)
      const found = contactPairs(region)
      expect(orderedIds(found)).toEqual(expected)
      expect(found.length / 2).toBe(expected.length)
    })

    test(`contactPairs with no dust-dust contact matches a brute-force wrapped check (${name})`, () => {
      setDustDust('none')
      const region = crowdedRegion(period)
      const b = region.bodies
      const expected = bruteContacts(b, period.size, (i, j) => b.kind[i] !== Kind.Dust || b.kind[j] !== Kind.Dust)
      expect(expected.length).toBeGreaterThan(20)
      const found = contactPairs(region)
      expect(orderedIds(found)).toEqual(expected)
      expect(found.length / 2).toBe(expected.length)
    })
  }

  test('pairs across each seam and the corner touch, and far images do not', () => {
    setDustDust('merge')
    const p = WIDE_CONTACT
    const region = periodicRegion(p)
    const b = region.bodies
    const hi = p.lowX + p.size
    b.add({ kind: Kind.Planet, x: p.lowX + 1, y: 0, mass: 1, radius: 3 })
    b.add({ kind: Kind.Planet, x: hi - 1, y: 0, mass: 1, radius: 3 })
    b.add({ kind: Kind.Planet, x: 0, y: p.lowY + 1, mass: 1, radius: 3 })
    b.add({ kind: Kind.Planet, x: 0, y: hi - 1, mass: 1, radius: 3 })
    b.add({ kind: Kind.Planet, x: p.lowX + 1, y: p.lowY + 1, mass: 1, radius: 3 })
    b.add({ kind: Kind.Planet, x: hi - 1, y: hi - 1, mass: 1, radius: 3 })
    b.add({ kind: Kind.Planet, x: p.lowX + 500_000, y: 77, mass: 1, radius: 3 })
    b.add({ kind: Kind.Planet, x: 200_000, y: 77, mass: 1, radius: 3 })
    const found = orderedIds(contactPairs(region))
    expect(found).toEqual(bruteContacts(b, p.size, () => true))
    expect(found.length).toBe(3)
  })

  test('star pairs leave the broadphase unless they are inside starHitScale of their radius sum, across the seam too', () => {
    setDustDust('merge')
    const p = WIDE_CONTACT
    const region = periodicRegion(p)
    const b = region.bodies
    const hi = p.lowX + p.size
    const touch = 0.5 * ACCRETION.starHitScale * 6
    b.add({ kind: Kind.Star, x: p.lowX + touch / 2, y: 0, mass: 1, radius: 3 })
    b.add({ kind: Kind.Star, x: hi - touch / 2, y: 0, mass: 1, radius: 3 })
    b.add({ kind: Kind.Star, x: 0, y: 40, mass: 1, radius: 3 })
    b.add({ kind: Kind.Star, x: 2, y: 40, mass: 1, radius: 3 })
    b.add({ kind: Kind.Planet, x: 1, y: 40, mass: 1, radius: 3 })
    const found = orderedIds(contactPairs(region))
    expect(found).toEqual(['1,2', '3,5', '4,5'])
    expect(found).toEqual(bruteContacts(b, p.size, () => true))
  })

  for (const [name, period] of [['wide', WIDE_WITHIN_PERIOD], ['narrow control', { size: 1_000_000, lowX: 0, lowY: 0 }]] as const) {
    test(`pairsWithin matches a brute-force wrapped check (${name})`, () => {
      const b = new Bodies()
      const rng = new Rng(21)
      crowdSeams(b, period, rng, [Kind.Dust, Kind.Star], () => 1)
      const include = (i: number): boolean => b.kind[i] === Kind.Dust
      const expected: number[] = []
      for (let i = 0; i < b.count; i++) {
        for (let j = i + 1; j < b.count; j++) {
          if (include(i) && include(j) && wrappedInside(b, i, j, period.size, WIDE_WITHIN)) {
            expected.push(i, j)
          }
        }
      }
      expect(expected.length).toBeGreaterThan(40)
      const found = pairsWithin(b, include, WIDE_WITHIN, period)
      expect(Array.from(found)).toEqual(expected)
    })
  }
})
