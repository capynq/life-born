import { describe, expect, test } from 'bun:test'
import { HaloPairs } from '../src/galaxies/haloPairs'
import { configUniverseDefaults, saveOffer } from '../src/save/boot'
import { HeartTitles } from '../src/galaxies/heartLatch'
import { RULES_VERSION, SAVE_FORMAT, SIM_FINGERPRINT, universeKey, type SaveIndexEntry } from '../src/save/format'
import { ignoredParams } from '../src/save/startup'

describe('page-state extras', () => {
  test('heart latches and halo pairs survive an export and import', () => {
    const hearts = new HeartTitles()
    hearts.observe(7, true, 1)
    hearts.observe(7, true, 2)
    const pairs = new HaloPairs()
    pairs.note('Alpha', 'Beta', 120)
    const restoredHearts = new HeartTitles(hearts.exportState())
    const restoredPairs = new HaloPairs(pairs.exportState())
    expect(restoredHearts.exportState()).toEqual(hearts.exportState())
    expect(restoredPairs.exportState()).toEqual(pairs.exportState())
    expect(restoredPairs.filter([{ type: 'merged', into: 'Alpha', absorbed: 'Beta' } as never], 130, true)).toEqual([])
  })
})

describe('ignored url values', () => {
  test('bad values are listed, good ones are not', () => {
    expect(ignoredParams('?seed=abc')).toEqual(['Ignored seed=abc'])
    expect(ignoredParams('?seed=-5')).toEqual(['Ignored seed=-5'])
    expect(ignoredParams('?speed=999')).toEqual(['Ignored speed=999'])
    expect(ignoredParams('?fate=banana')).toEqual(['Ignored fate=banana'])
    expect(ignoredParams('?lab=nonsense')).toEqual(['Ignored lab=nonsense'])
    expect(ignoredParams('?seed=7&speed=2&fate=crunch&lab=planets')).toEqual([])
    expect(ignoredParams('?seed=&lab=')).toEqual([])
  })
})

describe('a valid seed never offers another universe', () => {
  test('a different seed starts fresh even when another save is the newest', () => {
    const defaults = configUniverseDefaults()
    const other: SaveIndexEntry = { key: universeKey(9, defaults), seed: 9, options: defaults, mode: 'explore', savedAt: 10, steps: 1, format: SAVE_FORMAT, rules: RULES_VERSION, fingerprint: SIM_FINGERPRINT, summary: { simTime: 1, epochTime: 1, stars: 1, galaxies: 0, habitable: 0, yourStars: 0, heading: 'h' } }
    expect(saveOffer('?seed=7', [other], defaults)).toBeNull()
    expect(saveOffer('?seed=abc', [other], defaults)?.key).toBe(other.key)
  })
})
