import { describe, expect, test } from 'bun:test'
import { Flag, Kind } from '../src/sim/bodies'
import { portraitLookOf } from '../src/app/portraitLook'
import { PAIR_DWARF_COOLING_AGE } from '../src/systems/pairOrbit.constants'
import { dwarfSurfaceLook, starKindOf, starSurfaceLook } from '../src/render/closeStarLook'
import { whiteDwarfTempK } from '../src/render/closeRemnant'
import { PAIR_STAGE_CODE } from '../src/systems/binary'
import { starTempK } from '../src/systems/spin'
import { GAME_MASS_PER_SUN } from '../src/systems/star'
import { STAR_PORTRAIT_ART, renderStar, starLook } from '../src/ui/starPortrait'
import type { FrameData } from '../src/worker/protocol'

function frameOf(kind: number, flags: number, mass: number, age: number, stage = 0, mA = 0, mB = 0): FrameData {
  return {
    id: [7],
    kind: [kind],
    flags: [flags],
    mass: [mass],
    age: [age],
    feed: [0],
    life: [0.5],
    rot: [0],
    rotAge: [0],
    sysId: [7],
    sysForming: [0],
    rogueIdx: [0],
    pairStage: [stage],
    pairMassA: [mA],
    pairMassB: [mB],
    pairSep: [1],
  } as unknown as FrameData
}

describe('portrait look follows the close-up', () => {
  test('a star and a giant wear the surface of their close-up, spots and all', () => {
    const facts = { id: 77, omega: 1e-5, disc: null }
    for (const mass of [4, 12, 40]) {
      expect(starLook(Kind.Star, 0, mass, 500, 0, facts).face?.surface).toEqual(starSurfaceLook({ id: 77, mass, giant: false, omega: 1e-5, age: 500 }))
      expect(starLook(Kind.Star, Flag.Giant, mass, 500, 0, facts).face?.surface).toEqual(starSurfaceLook({ id: 77, mass, giant: true, omega: 1e-5 }))
    }
  })

  test('a white dwarf cools with its age as the close-up does', () => {
    for (const age of [0, 400, 5000]) {
      expect(starLook(Kind.WhiteDwarf, 0, 1, age).face?.surface).toEqual(dwarfSurfaceLook(0, whiteDwarfTempK(age)))
    }
  })

  test('a rogue planet gets a cold dark globe, not a star', () => {
    const look = starLook(Kind.Planet, Flag.Rogue, 0)
    expect(look.kind).toBe('rogue')
    const px = new Uint8ClampedArray(STAR_PORTRAIT_ART * STAR_PORTRAIT_ART * 4)
    renderStar(look, px)
    const centre = (24 * STAR_PORTRAIT_ART + 24) * 4
    expect(px[centre + 3]).toBe(255)
    expect(px[centre + 2]).toBeGreaterThanOrEqual(px[centre])
  })

  test('a giant is red in the middle, a hot star blue', () => {
    const middle = (flags: number, mass: number): [number, number] => {
      const px = new Uint8ClampedArray(STAR_PORTRAIT_ART * STAR_PORTRAIT_ART * 4)
      renderStar(starLook(Kind.Star, flags, mass), px)
      let [red, blue] = [0, 0]
      for (let y = 20; y < 28; y++) {
        for (let x = 20; x < 28; x++) {
          red += px[(y * STAR_PORTRAIT_ART + x) * 4]
          blue += px[(y * STAR_PORTRAIT_ART + x) * 4 + 2]
        }
      }
      return [red, blue]
    }
    const [giant, hot] = [middle(Flag.Giant, 12), middle(0, 60)]
    expect(giant[0]).toBeGreaterThan(2 * giant[1])
    expect(hot[1]).toBeGreaterThan(hot[0])
  })

  test('a white-dwarf binary shows its dwarf, not the pair as a star', () => {
    const wdStar = frameOf(Kind.Star, 0, 0.62 * GAME_MASS_PER_SUN, 500, PAIR_STAGE_CODE.wdStar, 0.35 * GAME_MASS_PER_SUN, 0.27 * GAME_MASS_PER_SUN)
    const look = portraitLookOf(1, wdStar, 0)
    expect(look.kind).toBe('white')
    expect(look.face?.surface.kind).toBe(dwarfSurfaceLook(0, whiteDwarfTempK(PAIR_DWARF_COOLING_AGE)).kind)
  })

  test('a pair before any death shows its primary at the primary mass', () => {
    const pair = frameOf(Kind.Star, 0, 1.3 * GAME_MASS_PER_SUN, 50, PAIR_STAGE_CODE.pair, 0.8 * GAME_MASS_PER_SUN, 0.5 * GAME_MASS_PER_SUN)
    expect(portraitLookOf(1, pair, 0).face?.surface.kind).toBe(starKindOf(starTempK(0.8 * GAME_MASS_PER_SUN)))
  })

  test('a single body is read as itself', () => {
    expect(portraitLookOf(1, frameOf(Kind.Star, Flag.Giant, 12, 5), 0).kind).toBe('giant')
    expect(portraitLookOf(1, frameOf(Kind.Planet, Flag.Rogue, 0, 5), 0).kind).toBe('rogue')
  })
})

describe('the portrait of a gas cloud (LB-135)', () => {
  test('it is a cloud of its own shape, never a star', () => {
    const draw = (id: number) => {
      const look = starLook(Kind.Dust, 0, 0.1, 500, 0, { id, omega: 0, disc: null })
      expect(look.kind).toBe('gas')
      expect(look.face).toBeUndefined()
      const px = new Uint8ClampedArray(64 * 64 * 4)
      renderStar(look, px, 64)
      return px
    }
    const a = draw(11)
    const lit = a.filter((v, k) => k % 4 === 3 && v > 0).length / (64 * 64)
    expect(lit).toBeGreaterThan(0.25)
    expect(lit).toBeLessThan(0.85)
    expect(draw(11)).toEqual(a)
    expect(draw(12)).not.toEqual(a)
  })
})
