import { describe, expect, test } from 'bun:test'
import { Flag, Kind } from '../src/sim/bodies'
import { FRESH_REMNANT_S, pickStarStop, starStopZoom, type StarFrame, type StarHome } from '../src/app/tourStars'
import { QUIET_NEUTRON_FLAG } from '../src/ui/describeKind'

interface Row {
  id: number
  kind: number
  flags?: number
  age?: number
  hole?: number
}

function frameOf(rows: Row[]): StarFrame {
  return {
    count: rows.length,
    id: rows.map((r) => r.id),
    kind: rows.map((r) => r.kind),
    flags: rows.map((r) => r.flags ?? 0),
    age: rows.map((r) => r.age ?? 0),
    radius: rows.map(() => 3),
    holeState: rows.map((r) => r.hole ?? 0),
  }
}

const homes: StarHome[] = [{ uid: 1, name: 'Evune', members: new Set([1, 2, 3, 4, 5, 6]) }]
const never = (): boolean => false

describe('the dying star a tour stop can visit', () => {
  test('a red giant of an established galaxy is offered, named by its galaxy', () => {
    const stop = pickStarStop(frameOf([{ id: 1, kind: Kind.Star }, { id: 2, kind: Kind.Star, flags: Flag.Giant }]), homes, never, 0)
    expect(stop).toMatchObject({ kind: 'giant', starId: 2, uid: 1, caption: 'Evune · a red giant' })
  })

  test('a giant outside every galaxy is not offered', () => {
    expect(pickStarStop(frameOf([{ id: 99, kind: Kind.Star, flags: Flag.Giant }]), homes, never, 0)).toBeNull()
  })

  test('a fresh remnant counts, an old one, a quiet neutron star and a central hole do not', () => {
    const rows: Row[] = [
      { id: 1, kind: Kind.WhiteDwarf, age: FRESH_REMNANT_S + 1 },
      { id: 2, kind: Kind.NeutronStar, flags: QUIET_NEUTRON_FLAG, age: 1 },
      { id: 3, kind: Kind.BlackHole, hole: 1, age: 1 },
    ]
    expect(pickStarStop(frameOf(rows), homes, never, 0)).toBeNull()
    expect(pickStarStop(frameOf([...rows, { id: 4, kind: Kind.NeutronStar, age: 5 }]), homes, never, 0)?.kind).toBe('pulsar')
    expect(pickStarStop(frameOf([{ id: 5, kind: Kind.WhiteDwarf, age: 5 }]), homes, never, 0)?.kind).toBe('whiteDwarf')
    expect(pickStarStop(frameOf([{ id: 6, kind: Kind.BlackHole, hole: 3, age: 5 }]), homes, never, 0)?.kind).toBe('blackHole')
  })

  test('a giant is preferred to a remnant, a star seen lately is skipped and the turn rotates the rest', () => {
    const rows: Row[] = [{ id: 1, kind: Kind.WhiteDwarf, age: 1 }, { id: 2, kind: Kind.Star, flags: Flag.Giant }, { id: 3, kind: Kind.Star, flags: Flag.Giant }]
    expect(pickStarStop(frameOf(rows), homes, never, 0)?.starId).toBe(2)
    expect(pickStarStop(frameOf(rows), homes, never, 1)?.starId).toBe(3)
    expect(pickStarStop(frameOf(rows), homes, (key) => key === 's2', 0)?.starId).toBe(3)
  })

  test('a star of a galaxy the tour showed lately is skipped', () => {
    const rows: Row[] = [{ id: 2, kind: Kind.Star, flags: Flag.Giant }]
    expect(pickStarStop(frameOf(rows), homes, (key) => key === 'g1', 0)).toBeNull()
  })

  test('the zoom lands the star at a set size and never past the camera maximum', () => {
    expect(starStopZoom(2, 100)).toBeCloseTo(7)
    expect(starStopZoom(0.001, 50)).toBe(50)
  })
})
