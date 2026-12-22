import { describe, expect, test } from 'bun:test'
import { HaloPairs } from '../src/galaxies/haloPairs'
import { configUniverseDefaults, saveOffer } from '../src/save/boot'
import { HeartTitles } from '../src/galaxies/heartLatch'
import { awayNote, emptyTally } from '../src/save/away'
import { RULES_VERSION, SAVE_FORMAT, SIM_FINGERPRINT, universeKey, type SaveRecord } from '../src/save/format'
import { isReadableRecord } from '../src/save/persist'
import { upgradeRecord } from '../src/save/migrate'
import { ignoredParams } from '../src/save/startup'

const MINUTE_MS = 60_000

function recordWithoutExtras(): SaveRecord {
  return {
    page: {
      names: { records: [] },
      away: emptyTally(0),
      lastSeen: { steps: 0, simTime: 0, wallMs: 0 },
      view: { x: 0, y: 0, zoom: 1, speed: 1, selectedBody: null, following: false },
    },
    summary: {},
    snapshot: {},
    host: { jetLastAt: [] },
  } as unknown as SaveRecord
}

describe('page-state extras', () => {
  test('a record saved before the extras still loads and starts empty', () => {
    const record = recordWithoutExtras()
    expect(isReadableRecord(record)).toBe(true)
    expect(record.page.heartTitles).toBeUndefined()
    expect(record.page.haloPairs).toBeUndefined()
    expect(new HeartTitles(record.page.heartTitles).exportState()).toEqual([])
    expect(new HaloPairs(record.page.haloPairs).exportState()).toEqual([])
  })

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

describe('welcome pick-up line', () => {
  const base = { nowMs: 5 * MINUTE_MS, savedAt: 0, summary: { simTime: 1, epochTime: 1, stars: 1, galaxies: 0, habitable: 0, yourStars: 0, heading: 'h' }, tally: emptyTally(0), stories: [] }

  test('names the gap between the save and leaving', () => {
    expect(awayNote({ ...base, leftAt: 14_000 }).lines).toContain('Picks up from your last save, 14 s before you left.')
    expect(awayNote({ ...base, leftAt: 5 * MINUTE_MS }).lines).toContain('Picks up from your last save, 5 min before you left.')
  })

  test('without a leave time it says only that it picks up from the save', () => {
    expect(awayNote(base).lines).toContain('Picks up from your last save.')
  })
})

describe('a valid seed never offers another universe', () => {
  test('a different seed starts fresh even when another save is the newest', () => {
    const defaults = configUniverseDefaults()
    const other = { key: universeKey(9, defaults), seed: 9, options: defaults, savedAt: 10, steps: 1, format: SAVE_FORMAT, fingerprint: SIM_FINGERPRINT, summary: { simTime: 1, epochTime: 1, stars: 1, galaxies: 0, habitable: 0, yourStars: 0, heading: 'h' } }
    expect(saveOffer('?seed=7', [other], defaults)).toBeNull()
    expect(saveOffer('?seed=abc', [other], defaults)?.key).toBe(other.key)
  })
})

const OLD_KEY = '2.ce27414f3'

function oldOptions(extra: Record<string, unknown> = {}): SaveRecord['options'] {
  return { ...configUniverseDefaults(), keepBirthMass: true, envelopeEscapes: true, binaries: true, halos: false, smbh: true, bhRule: 'vent', quasar: false, cosmos: true, galaxy: 'classic', ...extra } as unknown as SaveRecord['options']
}

function oldSave(rules: number | undefined, options: SaveRecord['options'], key = OLD_KEY): SaveRecord {
  return { ...recordWithoutExtras(), seed: 2, options, key, rules } as SaveRecord
}

function keysOf(options: SaveRecord['options']): string[] {
  return Object.keys(options).sort()
}

describe('saves written while the switches existed', () => {
  const REMAINING = ['fate', 'scale', 'spin', 'voidContrast']

  test('a pre-flip classic save resumes under its old key with only the options that remain', () => {
    for (const rules of [undefined, 1, 2, 3, 4, 5]) {
      const upgraded = upgradeRecord(oldSave(rules, oldOptions()))
      expect(keysOf(upgraded.record.options)).toEqual(REMAINING)
      expect(upgraded.record.key).toBe(OLD_KEY)
      expect(upgraded.record.rules).toBe(RULES_VERSION)
    }
  })

  test('every rules step from the save is taken once', () => {
    expect(upgradeRecord(oldSave(1, oldOptions())).steps).toEqual(Array.from({ length: RULES_VERSION - 1 }, (_, i) => i + 1))
    expect(upgradeRecord(oldSave(undefined, oldOptions())).steps).toEqual(Array.from({ length: RULES_VERSION - 1 }, (_, i) => i + 1))
  })

  test('a save made with a removed switch off its default takes the key of the options that remain', () => {
    const base = configUniverseDefaults()
    for (const rules of [4, 5]) {
      for (const extra of [{ halos: true }, { smbh: false }, { binaries: false }, { quasar: true }, { bhRule: 'decline' }, { galaxy: 'classic' }]) {
        const upgraded = upgradeRecord(oldSave(rules, oldOptions(extra), '2.c00000000')).record
        expect(keysOf(upgraded.options)).toEqual(REMAINING)
        expect(upgraded.key).toBe(universeKey(2, base))
      }
    }
  })

  test('a save made with birth mass dropped or envelope escapes off takes the key of the options that remain', () => {
    const base = configUniverseDefaults()
    for (const rules of [4, 5, 6, 7]) {
      for (const extra of [{ keepBirthMass: false }, { envelopeEscapes: false }]) {
        const upgraded = upgradeRecord(oldSave(rules, oldOptions(extra), '2.c00000000')).record
        expect(keysOf(upgraded.options)).toEqual(REMAINING)
        expect(upgraded.key).toBe(universeKey(2, base))
      }
    }
  })

  test('a rules-7 save drops the two switches from its options and its feature state and keeps its key', () => {
    const record = oldSave(7, oldOptions())
    record.snapshot = { featureState: { starGrowth: true, envelopeEscapes: false, envelopeLedger: { deaths: 1 } } } as unknown as SaveRecord['snapshot']
    const upgraded = upgradeRecord(record)
    expect(upgraded.steps).toEqual([7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
    expect(keysOf(upgraded.record.options)).toEqual(REMAINING)
    expect(upgraded.record.key).toBe(OLD_KEY)
    expect(upgraded.record.snapshot.featureState).toEqual({ envelopeLedger: { deaths: 1 } })
  })

  test('a default save keeps its stored key', () => {
    expect(upgradeRecord(oldSave(4, oldOptions({ galaxy: 'a' }))).record.key).toBe(OLD_KEY)
    expect(upgradeRecord(oldSave(5, oldOptions({ galaxy: 'a' }))).record.key).toBe(OLD_KEY)
  })
})

describe('the removed planets and metals options', () => {
  test('a rules-4 save made with them drops the fields and takes the key of the options that remain', () => {
    const base = configUniverseDefaults()
    const options = { ...base, planets: 'forming', metals: 'planets' } as unknown as SaveRecord['options']
    const record = { ...recordWithoutExtras(), seed: 2, options, key: '2.c00000000', rules: 4 } as SaveRecord
    const upgraded = upgradeRecord(record).record
    expect('planets' in upgraded.options || 'metals' in upgraded.options).toBe(false)
    expect(upgraded.key).toBe(universeKey(2, base))
    expect(upgraded.rules).toBe(RULES_VERSION)
  })

  test('a default rules-4 save keeps its key', () => {
    const base = configUniverseDefaults()
    const options = { ...base, metals: 'trace' } as unknown as SaveRecord['options']
    const record = { ...recordWithoutExtras(), seed: 2, options, key: universeKey(2, base), rules: 4 } as SaveRecord
    expect(upgradeRecord(record).record.key).toBe(universeKey(2, base))
  })
})
