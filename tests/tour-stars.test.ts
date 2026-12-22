import { describe, expect, test } from 'bun:test'
import { Flag, Kind } from '../src/sim/bodies'
import { FRESH_REMNANT_S, pickStarStop, STAR_STOP_NEIGHBOUR_PX, STAR_STOP_PX, starStopHolds, starStopZoom, type StarFrame, type StarHome } from '../src/app/tourStars'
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
    const pulsar = pickStarStop(frameOf([...rows, { id: 4, kind: Kind.NeutronStar, age: 5 }]), homes, never, 0)
    expect(pulsar).toMatchObject({ kind: 'pulsar', caption: 'Evune · a pulsar' })
    expect(pickStarStop(frameOf([{ id: 5, kind: Kind.WhiteDwarf, age: 5 }]), homes, never, 0)?.kind).toBe('whiteDwarf')
    expect(pickStarStop(frameOf([{ id: 6, kind: Kind.BlackHole, hole: 3, age: 5 }]), homes, never, 0)?.kind).toBe('blackHole')
  })

  test('a neutron star stop is named by what its spin columns show', () => {
    const born = { ...frameOf([{ id: 4, kind: Kind.NeutronStar, age: 1 }]), mass: [4.2], rot: [(-2 * Math.PI) / 0.11], rotAge: [0] }
    expect(pickStarStop(born, homes, never, 0)).toMatchObject({ kind: 'pulsar', caption: 'Evune · a newborn neutron star' })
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

  test('the zoom keeps the stars around the target small, the target within its size cap, and never passes the camera maximum', () => {
    expect(starStopZoom(2, 2, 100)).toBeCloseTo(STAR_STOP_NEIGHBOUR_PX / 2)
    expect(starStopZoom(20, 1, 100)).toBeCloseTo(STAR_STOP_PX / 20)
    expect(starStopZoom(2, 0, 100)).toBeCloseTo(STAR_STOP_PX / 2)
    expect(starStopZoom(0.001, 0.001, 50)).toBe(50)
  })
})

describe('a stop still holds while its star is what it was picked as', () => {
  test('a giant holds while it is a giant, and not once it is gone or is a plain star in the same body', () => {
    const giants = frameOf([{ id: 2, kind: Kind.Star, flags: Flag.Giant }])
    expect(starStopHolds(giants, 2, 'giant')).toBe(true)
    expect(starStopHolds(giants, 9, 'giant')).toBe(false)
    expect(starStopHolds(frameOf([{ id: 2, kind: Kind.Star }]), 2, 'giant')).toBe(false)
    expect(starStopHolds(frameOf([{ id: 2, kind: Kind.WhiteDwarf }]), 2, 'giant')).toBe(false)
  })

  test('a remnant holds while its body exists', () => {
    const frame = frameOf([{ id: 3, kind: Kind.WhiteDwarf }])
    expect(starStopHolds(frame, 3, 'whiteDwarf')).toBe(true)
    expect(starStopHolds(frame, 4, 'whiteDwarf')).toBe(false)
  })
})
