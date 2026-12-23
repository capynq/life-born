import { describe, expect, test } from 'bun:test'
import { pairDeaths } from '../src/app/pairDeaths'
import { PAIR_DEATHS_KEPT } from '../src/app/pairDeaths.constants'
import { pairStarCard, pairTogetherLine } from '../src/app/pairStarCard'
import { Flag, Kind } from '../src/sim/bodies'
import { regimeOf } from '../src/systems/binary'
import { pairDisplayOf } from '../src/systems/pairDisplay'
import { lifetimeOfMass } from '../src/systems/star'
import type { FrameData } from '../src/worker/protocol'

const SEED = 1

function idOf(regime: string): number {
  for (let id = 10; ; id++) {
    if (regimeOf(SEED, id) === regime) {
      return id
    }
  }
}

function frameOf(stage: number, mA: number, mB: number, age: number, flags = 0, life = 0.4, sep = 2): FrameData {
  const col = (v: number): Float64Array => Float64Array.of(v)
  return {
    count: 1, id: Int32Array.of(idOf('mid')), kind: Uint8Array.of(Kind.Star), flags: Uint8Array.of(flags), mass: col(mA + mB), age: col(age), life: col(life), rot: col(0), rotAge: col(0),
    pairStage: Uint8Array.of(stage), pairMassA: col(mA), pairMassB: col(mB), pairSep: col(sep), systemId: Int32Array.of(5), epochTime: 0,
  } as unknown as FrameData
}

describe('what a card says of either star of a pair', () => {
  test('two living stars each have their own mass, heat, life and picture, and one age', () => {
    const frame = frameOf(1, 14, 6, 100)
    const [a, b] = ([0, 1] as const).map((sun) => pairStarCard(SEED, frame, 0, sun, 3, 'Kepler'))
    expect([a?.lines.title, b?.lines.title]).toEqual(['Kepler A', 'Kepler B'])
    expect(a?.lines.mass).not.toBe(b?.lines.mass)
    expect(a?.lines.life).not.toBe(b?.lines.life)
    expect(a?.lines.age).toBe(b?.lines.age ?? '')
    expect(a?.heat).toMatch(/^Heat [\d,]+ K$/)
    expect(a?.heat).not.toBe(b?.heat)
    expect([a?.look.kind, b?.look.kind]).toEqual(['star', 'star'])
    expect(a?.look.radius).toBeGreaterThan(b?.look.radius ?? 99)
    expect(a?.pair).toBe(b?.pair ?? '')
  })

  test('a dead A is a white dwarf that says about how long if its death was seen, B the giant beside it', () => {
    const frame = frameOf(3, 7, 10, lifetimeOfMass(12) * 1.4, Flag.Giant, 0.95)
    pairDeaths.clear()
    expect(pairStarCard(SEED, frame, 0, 0, 3, 'Kepler')?.lines.stage).toBeUndefined()
    pairDeaths.note(frame.id[0], frame.age[0] - 20)
    const a = pairStarCard(SEED, frame, 0, 0, 3, 'Kepler')
    const b = pairStarCard(SEED, frame, 0, 1, 3, 'Kepler')
    expect(a?.look.kind).toBe('white')
    expect(a?.lines.stage).toMatch(/^Stage white dwarf for about /)
    expect(a?.lines.life).toBeUndefined()
    expect(a?.lines.age).toBe(b?.lines.age ?? '')
    expect(b?.look.kind).toBe('giant')
    expect(b?.heat).toBe('Heat 3,500 K')
    pairDeaths.clear()
  })

  test('the deaths kept are bounded, the oldest let go first', () => {
    pairDeaths.clear()
    for (let id = 0; id <= PAIR_DEATHS_KEPT; id++) {
      pairDeaths.note(id, 1)
    }
    expect([pairDeaths.diedAt(0), pairDeaths.diedAt(1), pairDeaths.diedAt(PAIR_DEATHS_KEPT)]).toEqual([undefined, 1, 1])
    pairDeaths.clear()
  })

  test('a body that is no pair has none', () => {
    expect(pairStarCard(SEED, frameOf(0, 14, 0, 100), 0, 0, 3, 'Kepler')).toBeNull()
  })

  test('the line on the two gives the distance now within its swing', () => {
    const pair = pairDisplayOf(SEED, idOf('mid'), 1, 14, 6, 2)
    if (pair === null) {
      throw new Error('no pair')
    }
    const [near, far] = [pairTogetherLine(pair, 0), pairTogetherLine(pair, Math.PI)]
    expect(near).toMatch(/^[\d.]+ AU apart now · one turn takes /)
    if (pair.e > 0.05) {
      const [, least, most] = near.match(/· ([\d.]+) to ([\d.]+) AU$/) ?? []
      expect(near.startsWith(`${least} AU`)).toBe(true)
      expect(far.startsWith(`${most} AU`)).toBe(true)
    }
  })
})
