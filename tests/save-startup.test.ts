import { describe, expect, test } from 'bun:test'
import { HaloPairs } from '../src/galaxies/haloPairs'
import { configUniverseDefaults, saveOffer } from '../src/save/boot'
import { HeartTitles } from '../src/galaxies/heartLatch'
import { awayNote, emptyTally } from '../src/save/away'
import { SAVE_FORMAT, SIM_FINGERPRINT, universeKey, type SaveRecord } from '../src/save/format'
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

describe('ignored URL values', () => {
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

describe('the flip to galaxy A on resume', () => {
  function savedWith(rules: number | undefined, galaxy: 'classic' | 'a' | undefined): SaveRecord {
    const options = { ...configUniverseDefaults(), galaxy }
    const { galaxy: _dropped, ...rest } = options
    return { ...recordWithoutExtras(), seed: 2, options: galaxy === undefined ? (rest as SaveRecord['options']) : options, key: universeKey(2, { ...options, galaxy: undefined }), rules } as SaveRecord
  }

  test('a pre-flip classic save resumes as galaxy A under its old key', () => {
    const upgraded = upgradeRecord(savedWith(1, 'classic'))
    expect(upgraded.record.options.galaxy).toBe('a')
    expect(upgraded.record.key).toBe('2.ce27414f3')
    expect(upgraded.record.rules).toBe(5)
    expect('metals' in upgraded.record.options).toBe(false)
    expect(upgraded.steps).toEqual([1, 2, 3, 4])
  })

  test('a pre-flip save with no rules field or no galaxy field also resumes as galaxy A', () => {
    expect(upgradeRecord(savedWith(undefined, 'classic')).record.options.galaxy).toBe('a')
    expect(upgradeRecord(savedWith(undefined, undefined)).record.options.galaxy).toBe('a')
  })

  test('a classic save made after the flip stays classic', () => {
    const upgraded = upgradeRecord(savedWith(2, 'classic'))
    expect(upgraded.record.options.galaxy).toBe('classic')
    expect('metals' in upgraded.record.options).toBe(false)
    expect(upgraded.record.key).toBe(universeKey(2, { ...upgraded.record.options, galaxy: undefined }))
    expect(upgraded.steps).toEqual([2, 3, 4])
  })
})

describe('the removed planets and metals options', () => {
  test('a rules-4 save made with them drops the fields and takes the key of the options that remain', () => {
    const base = configUniverseDefaults()
    const options = { ...base, planets: 'forming', metals: 'planets' } as unknown as SaveRecord['options']
    const legacyKey = '2.c00000000'
    const record = { ...recordWithoutExtras(), seed: 2, options, key: legacyKey, rules: 4 } as SaveRecord
    const upgraded = upgradeRecord(record).record
    expect('planets' in upgraded.options || 'metals' in upgraded.options).toBe(false)
    expect(upgraded.key).toBe(universeKey(2, base))
    expect(upgraded.rules).toBe(5)
  })

  test('a default rules-4 save keeps its key', () => {
    const base = configUniverseDefaults()
    const options = { ...base, metals: 'trace' } as unknown as SaveRecord['options']
    const record = { ...recordWithoutExtras(), seed: 2, options, key: universeKey(2, base), rules: 4 } as SaveRecord
    expect(upgradeRecord(record).record.key).toBe(universeKey(2, base))
  })
})
