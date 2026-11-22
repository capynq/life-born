import { describe, expect, test } from 'bun:test'
import { configUniverseDefaults, isLoadable, saveOffer } from '../src/save/boot'
import { optionsAtRules, SAVE_FORMAT, SIM_FINGERPRINT, universeKey, type SaveIndexEntry, type UniverseOptions } from '../src/save/format'

const DEFAULTS: UniverseOptions = configUniverseDefaults()

function entryFor(seed: number, savedAt: number, options: UniverseOptions = DEFAULTS, overrides: Partial<SaveIndexEntry> = {}): SaveIndexEntry {
  return {
    key: universeKey(seed, options),
    seed,
    options,
    savedAt,
    steps: 9000,
    format: SAVE_FORMAT,
    fingerprint: SIM_FINGERPRINT,
    summary: { simTime: 300, epochTime: 300, stars: 10, galaxies: 1, habitable: 0, yourStars: 0, heading: 'h' },
    ...overrides,
  }
}

describe('save boot offers', () => {
  test('a bare URL offers the newest save', () => {
    const older = entryFor(5, 1)
    const newer = entryFor(9, 2)
    expect(saveOffer('', [older, newer], DEFAULTS)).toEqual(newer)
    expect(saveOffer('', [], DEFAULTS)).toBeNull()
  })

  test('a seed URL offers only its own universe', () => {
    const two = entryFor(2, 1)
    const seven = entryFor(7, 2)
    const index = [seven, two]
    expect(saveOffer('?seed=7', index, DEFAULTS)).toEqual(seven)
    expect(saveOffer('?seed=3', index, DEFAULTS)).toBeNull()
    expect(saveOffer('?seed=2', index, DEFAULTS)).toEqual(two)
    expect(saveOffer('?seed=2&birthmass=' + (DEFAULTS.keepBirthMass ? '0' : '1'), index, DEFAULTS)).toBeNull()
  })

  test('labs, autobang and resume=0 never offer', () => {
    const index = [entryFor(2, 1)]
    expect(saveOffer('?lab=bench', index, DEFAULTS)).toBeNull()
    expect(saveOffer('?autobang=1', index, DEFAULTS)).toBeNull()
    expect(saveOffer('?seed=2&autobang=1', index, DEFAULTS)).toBeNull()
    expect(saveOffer('?resume=0', index, DEFAULTS)).toBeNull()
    expect(saveOffer('?seed=2&resume=0', index, DEFAULTS)).toBeNull()
  })

  test('a save with another fingerprint still loads, but another format does not', () => {
    expect(isLoadable(entryFor(2, 1))).toBe(true)
    expect(isLoadable(entryFor(2, 1, DEFAULTS, { fingerprint: 'another-build' }))).toBe(true)
    expect(isLoadable(entryFor(2, 1, DEFAULTS, { format: SAVE_FORMAT + 1 }))).toBe(false)
  })

  test('an explicit seed still finds a save made under older default options', () => {
    const olderDefaults: UniverseOptions = { ...DEFAULTS, keepBirthMass: !DEFAULTS.keepBirthMass }
    const older = entryFor(2, 5, olderDefaults)
    expect(saveOffer('?seed=2', [older], DEFAULTS)).toEqual(older)
    expect(saveOffer('?seed=2&birthmass=' + (olderDefaults.keepBirthMass ? '1' : '0'), [older], DEFAULTS)).toEqual(older)
    expect(saveOffer('?seed=2&birthmass=' + (DEFAULTS.keepBirthMass ? '1' : '0'), [older], DEFAULTS)).toBeNull()
  })
})

describe('saves made before the flip to galaxy A', () => {
  const CLASSIC_OPTIONS: UniverseOptions = { ...DEFAULTS, galaxy: 'classic' }
  const { galaxy: _omitted, ...NO_GALAXY } = DEFAULTS
  const oldEntry = (seed: number, options: UniverseOptions, overrides: Partial<SaveIndexEntry> = {}): SaveIndexEntry => ({
    ...entryFor(seed, 1, options),
    key: universeKey(seed, { ...options, galaxy: undefined }),
    rules: 1,
    ...overrides,
  })

  test('a plain URL offers a pre-flip classic save under its old key, and it reads as galaxy A', () => {
    const old = oldEntry(2, CLASSIC_OPTIONS)
    expect(old.key).toBe('2.ce27414f3')
    expect(saveOffer('?seed=2', [old], DEFAULTS)).toEqual(old)
    expect(saveOffer('', [old], DEFAULTS)).toEqual(old)
    expect(optionsAtRules(old.options, old.rules).galaxy).toBe('a')
  })

  test('a pre-flip save with no rules field is offered the same way', () => {
    const old = oldEntry(2, CLASSIC_OPTIONS, { rules: undefined })
    expect(saveOffer('?seed=2', [old], DEFAULTS)).toEqual(old)
    expect(optionsAtRules(old.options, old.rules).galaxy).toBe('a')
  })

  test('an index entry whose options lack a galaxy field is still offered to a plain URL', () => {
    const old = oldEntry(2, NO_GALAXY as UniverseOptions, { rules: undefined })
    expect(saveOffer('?seed=2', [old], DEFAULTS)).toEqual(old)
  })

  test('an index entry with no galaxy field is found through the fallback when another option differs', () => {
    const birthMassOff: UniverseOptions = { ...NO_GALAXY, keepBirthMass: !DEFAULTS.keepBirthMass } as UniverseOptions
    const old = oldEntry(2, birthMassOff, { rules: undefined })
    expect(saveOffer('?seed=2', [old], DEFAULTS)).toEqual(old)
  })
})
