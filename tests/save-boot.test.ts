import { describe, expect, test } from 'bun:test'
import { configUniverseDefaults, isLoadable, saveOffer } from '../src/save/boot'
import { SAVE_FORMAT, SIM_FINGERPRINT, universeKey, type SaveIndexEntry, type UniverseOptions } from '../src/save/format'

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
    expect(saveOffer('?seed=2&halos=1', index, DEFAULTS)).toBeNull()
    expect(saveOffer('?seed=2&halos=0', index, DEFAULTS)).toBeNull()
    expect(saveOffer('?seed=2&halos=0&smbh=1', index, DEFAULTS)).toEqual(two)
  })

  test('labs, autobang and resume=0 never offer', () => {
    const index = [entryFor(2, 1)]
    expect(saveOffer('?lab=bench', index, DEFAULTS)).toBeNull()
    expect(saveOffer('?autobang=1', index, DEFAULTS)).toBeNull()
    expect(saveOffer('?seed=2&autobang=1', index, DEFAULTS)).toBeNull()
    expect(saveOffer('?resume=0', index, DEFAULTS)).toBeNull()
    expect(saveOffer('?seed=2&resume=0', index, DEFAULTS)).toBeNull()
  })

  test('a cosmos save and a ?cosmos=0 save are offered only to their own URL', () => {
    const cosmos = entryFor(2, 1)
    const legacy = entryFor(2, 2, { ...DEFAULTS, cosmos: false })
    expect(legacy.key).not.toBe(cosmos.key)
    const index = [cosmos, legacy]
    expect(saveOffer('?seed=2', index, DEFAULTS)).toEqual(cosmos)
    expect(saveOffer('?seed=2&cosmos=1', index, DEFAULTS)).toEqual(cosmos)
    expect(saveOffer('?seed=2&cosmos=0', index, DEFAULTS)).toEqual(legacy)
  })

  test('a save with another fingerprint still loads, but another format does not', () => {
    expect(isLoadable(entryFor(2, 1))).toBe(true)
    expect(isLoadable(entryFor(2, 1, DEFAULTS, { fingerprint: 'another-build' }))).toBe(true)
    expect(isLoadable(entryFor(2, 1, DEFAULTS, { format: SAVE_FORMAT + 1 }))).toBe(false)
  })

  test('an explicit seed still finds a save made under older default options', () => {
    const olderDefaults: UniverseOptions = { ...DEFAULTS, halos: !DEFAULTS.halos }
    const older = entryFor(2, 5, olderDefaults)
    expect(saveOffer('?seed=2', [older], DEFAULTS)).toEqual(older)
    expect(saveOffer('?seed=2&halos=' + (olderDefaults.halos ? '1' : '0'), [older], DEFAULTS)).toEqual(older)
    expect(saveOffer('?seed=2&halos=' + (DEFAULTS.halos ? '1' : '0'), [older], DEFAULTS)).toBeNull()
    expect(saveOffer('?seed=2&cosmos=0', [entryFor(2, 5)], DEFAULTS)).toBeNull()
  })
})
