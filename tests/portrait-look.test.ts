import { describe, expect, test } from 'bun:test'
import { Flag, Kind } from '../src/sim/bodies'
import { portraitLookOf } from '../src/app/portraitLook'
import { PAIR_DWARF_COOLING_AGE } from '../src/app/selfFocus'
import { GIANT_TEMP_K } from '../src/render/closeStarLook'
import { whiteDwarfTempK } from '../src/render/closeRemnant'
import { rampFor } from '../src/render/closeStar'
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
    pairStage: [stage],
    pairMassA: [mA],
    pairMassB: [mB],
    pairSep: [1],
  } as unknown as FrameData
}

describe('portrait look follows the close-up', () => {
  test('a star keeps the map-dot temperature, a giant the close-up giant temperature', () => {
    const mass = 0.4 * GAME_MASS_PER_SUN
    expect(starLook(Kind.Star, 0, mass).tempK).toBe(Math.round(starTempK(mass)))
    expect(starLook(Kind.Star, Flag.Giant, mass).tempK).toBe(GIANT_TEMP_K)
  })

  test('a white dwarf cools with its age as the close-up does', () => {
    expect(starLook(Kind.WhiteDwarf, 0, 1, 0).tempK).toBe(Math.round(whiteDwarfTempK(0)))
    expect(starLook(Kind.WhiteDwarf, 0, 1, 400).tempK).toBe(Math.round(whiteDwarfTempK(400)))
    expect(starLook(Kind.WhiteDwarf, 0, 1, 400).tempK).toBeLessThan(starLook(Kind.WhiteDwarf, 0, 1, 0).tempK)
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

  test('a portrait pixel comes from the close-up ramp of the same temperature', () => {
    const look = starLook(Kind.Star, Flag.Giant, GAME_MASS_PER_SUN)
    const px = new Uint8ClampedArray(STAR_PORTRAIT_ART * STAR_PORTRAIT_ART * 4)
    renderStar(look, px)
    const centre = (24 * STAR_PORTRAIT_ART + 24) * 4
    expect(px[centre]).toBeGreaterThan(px[centre + 2])
    expect(rampFor(look.tempK).length).toBe(4)
  })

  test('a white-dwarf binary shows its dwarf, not the pair as a star', () => {
    const wdStar = frameOf(Kind.Star, 0, 0.62 * GAME_MASS_PER_SUN, 500, PAIR_STAGE_CODE.wdStar, 0.35 * GAME_MASS_PER_SUN, 0.27 * GAME_MASS_PER_SUN)
    const look = portraitLookOf(1, wdStar, 0)
    expect(look.kind).toBe('white')
    expect(look.tempK).toBe(Math.round(whiteDwarfTempK(PAIR_DWARF_COOLING_AGE)))
  })

  test('a pair before any death shows its primary at the primary mass', () => {
    const pair = frameOf(Kind.Star, 0, 1.3 * GAME_MASS_PER_SUN, 5, PAIR_STAGE_CODE.pair, 0.8 * GAME_MASS_PER_SUN, 0.5 * GAME_MASS_PER_SUN)
    expect(portraitLookOf(1, pair, 0).tempK).toBe(Math.round(starTempK(0.8 * GAME_MASS_PER_SUN)))
  })

  test('a single body is read as itself', () => {
    expect(portraitLookOf(1, frameOf(Kind.Star, Flag.Giant, 12, 5), 0).kind).toBe('giant')
    expect(portraitLookOf(1, frameOf(Kind.Planet, Flag.Rogue, 0, 5), 0).kind).toBe('rogue')
  })
})
