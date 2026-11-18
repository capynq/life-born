import { describe, expect, test } from 'bun:test'
import { Kind } from '../src/sim/bodies'
import { centralHoleFacts, type HoleSource } from '../src/galaxies/centralHole'
import { HOLE_STATE } from '../src/features/smbh'

interface Row {
  id: number
  kind: number
  x: number
  y: number
  mass: number
  state: number
}

function sourceOf(rows: Row[]): HoleSource {
  return {
    count: rows.length,
    id: rows.map((r) => r.id),
    kind: rows.map((r) => r.kind),
    x: rows.map((r) => r.x),
    y: rows.map((r) => r.y),
    mass: rows.map((r) => r.mass),
    holeState: rows.map((r) => r.state),
  }
}

const STARS: Row[] = [
  { id: 1, kind: Kind.Star, x: 0, y: 0, mass: 300, state: HOLE_STATE.none },
  { id: 2, kind: Kind.Star, x: 10, y: 0, mass: 300, state: HOLE_STATE.none },
  { id: 3, kind: Kind.WhiteDwarf, x: 0, y: 10, mass: 100, state: HOLE_STATE.none },
]
const GALAXY = { members: new Set([1, 2, 3, 9]), cx: 3, cy: 3, radius: 20 }
const STELLAR = 700

describe('central hole of a galaxy with the cap on', () => {
  test('a member hole below the cap is the central hole, with the true mass as a share of stars', () => {
    const rows = [...STARS, { id: 9, kind: Kind.BlackHole, x: 2, y: 2, mass: 150, state: HOLE_STATE.belowTarget }]
    expect(centralHoleFacts(sourceOf(rows), GALAXY, STELLAR, 'vent')).toEqual({ mass: 150, stellarMass: STELLAR, full: false })
  })

  test('a hole at the cap is flagged full under the rule it runs', () => {
    const rows = [...STARS, { id: 9, kind: Kind.BlackHole, x: 2, y: 2, mass: 150, state: HOLE_STATE.atCap }]
    expect(centralHoleFacts(sourceOf(rows), GALAXY, STELLAR, 'vent')?.full).toBe('vent')
    expect(centralHoleFacts(sourceOf(rows), GALAXY, STELLAR, 'decline')?.full).toBe('decline')
  })

  test('among member holes the most massive central one wins, and a merged hole keeps its full mass', () => {
    const rows = [
      ...STARS,
      { id: 9, kind: Kind.BlackHole, x: 2, y: 2, mass: 150, state: HOLE_STATE.belowTarget },
      { id: 8, kind: Kind.BlackHole, x: 4, y: 2, mass: 420, state: HOLE_STATE.atCap },
    ]
    const galaxy = { ...GALAXY, members: new Set([1, 2, 3, 8, 9]) }
    expect(centralHoleFacts(sourceOf(rows), galaxy, STELLAR, 'vent')).toEqual({ mass: 420, stellarMass: STELLAR, full: 'vent' })
  })

  test('a non-central hole gives no line, and so does a galaxy with no hole at all', () => {
    const nonCentral = [...STARS, { id: 9, kind: Kind.BlackHole, x: 2, y: 2, mass: 150, state: HOLE_STATE.nonCentral }]
    expect(centralHoleFacts(sourceOf(nonCentral), GALAXY, STELLAR, 'vent')).toBeUndefined()
    expect(centralHoleFacts(sourceOf(STARS), GALAXY, STELLAR, 'vent')).toBeUndefined()
  })

  test('a central hole outside the members is taken only when it lies within the galaxy radius', () => {
    const near = [...STARS, { id: 40, kind: Kind.BlackHole, x: 5, y: 5, mass: 90, state: HOLE_STATE.belowTarget }]
    expect(centralHoleFacts(sourceOf(near), GALAXY, STELLAR, 'vent')?.mass).toBe(90)
    const far = [...STARS, { id: 40, kind: Kind.BlackHole, x: 500, y: 5, mass: 90, state: HOLE_STATE.belowTarget }]
    expect(centralHoleFacts(sourceOf(far), GALAXY, STELLAR, 'vent')).toBeUndefined()
  })

  test('no stars means no share, so no line', () => {
    const rows = [{ id: 9, kind: Kind.BlackHole, x: 2, y: 2, mass: 150, state: HOLE_STATE.belowTarget }]
    expect(centralHoleFacts(sourceOf(rows), GALAXY, 0, 'vent')).toBeUndefined()
  })
})
