import { describe, expect, test } from 'bun:test'
import { configUniverseDefaults, saveOffer } from '../src/save/boot'
import { isCurrentSave, RULES_VERSION, SAVE_FORMAT, SIM_FINGERPRINT, universeKey, type SaveIndexEntry, type UniverseOptions } from '../src/save/format'

const DEFAULTS: UniverseOptions = configUniverseDefaults()

function entryFor(seed: number, savedAt: number, options: UniverseOptions = DEFAULTS, overrides: Partial<SaveIndexEntry> = {}): SaveIndexEntry {
  return {
    key: universeKey(seed, options),
    seed,
    options,
    mode: 'explore',
    savedAt,
    steps: 9000,
    format: SAVE_FORMAT,
    rules: RULES_VERSION,
    fingerprint: SIM_FINGERPRINT,
    summary: { simTime: 300, epochTime: 300, stars: 10, galaxies: 1, habitable: 0, yourStars: 0, heading: 'h' },
    ...overrides,
  }
}

describe('save boot offers', () => {
  test('a bare url offers the newest save', () => {
    const older = entryFor(5, 1)
    const newer = entryFor(9, 2)
    expect(saveOffer('', [older, newer], DEFAULTS)).toEqual(newer)
    expect(saveOffer('', [], DEFAULTS)).toBeNull()
  })

  test('a seed url offers only its own universe', () => {
    const two = entryFor(2, 1)
    const seven = entryFor(7, 2)
    const index = [seven, two]
    expect(saveOffer('?seed=7', index, DEFAULTS)).toEqual(seven)
    expect(saveOffer('?seed=3', index, DEFAULTS)).toBeNull()
    expect(saveOffer('?seed=2', index, DEFAULTS)).toEqual(two)
    expect(saveOffer('?seed=2&spin=3', index, DEFAULTS)).toBeNull()
  })

  test('labs, autobang and resume=0 never offer', () => {
    const index = [entryFor(2, 1)]
    expect(saveOffer('?lab=bench', index, DEFAULTS)).toBeNull()
    expect(saveOffer('?autobang=1', index, DEFAULTS)).toBeNull()
    expect(saveOffer('?seed=2&autobang=1', index, DEFAULTS)).toBeNull()
    expect(saveOffer('?resume=0', index, DEFAULTS)).toBeNull()
    expect(saveOffer('?seed=2&resume=0', index, DEFAULTS)).toBeNull()
  })

  test('a save of this version loads whatever its fingerprint; one of other rules or another format does not', () => {
    expect(isCurrentSave(entryFor(2, 1))).toBe(true)
    expect(isCurrentSave(entryFor(2, 1, DEFAULTS, { fingerprint: 'another-build' }))).toBe(true)
    expect(isCurrentSave(entryFor(2, 1, DEFAULTS, { rules: RULES_VERSION - 1 }))).toBe(false)
    expect(isCurrentSave(entryFor(2, 1, DEFAULTS, { rules: RULES_VERSION + 1 }))).toBe(false)
    expect(isCurrentSave(entryFor(2, 1, DEFAULTS, { rules: undefined }))).toBe(false)
    expect(isCurrentSave(entryFor(2, 1, DEFAULTS, { format: SAVE_FORMAT + 1 }))).toBe(false)
  })

  test('an explicit seed still finds a save made under older default options', () => {
    const olderDefaults: UniverseOptions = { ...DEFAULTS, spin: 3 }
    const older = entryFor(2, 5, olderDefaults)
    expect(saveOffer('?seed=2', [older], DEFAULTS)).toEqual(older)
    expect(saveOffer('?seed=2&spin=3', [older], DEFAULTS)).toEqual(older)
    expect(saveOffer('?seed=2&spin=5', [older], DEFAULTS)).toBeNull()
  })
})
