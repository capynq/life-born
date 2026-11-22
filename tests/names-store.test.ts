import { describe, expect, test } from 'bun:test'
import { NameBook, type SavedNames } from '../src/names/book'
import { loadSavedNames, saveSavedNames, type NameStorage } from '../src/names/store'
import { SIM_FINGERPRINT, UNIVERSE_OPTION_KEYS, universeKey, type UniverseOptions } from '../src/save/format'
import type { ToWorker, WorldParams } from '../src/worker/protocol'

type InitMessage = Extract<ToWorker, { type: 'init' }>
type UniverseInitKey =
  | Exclude<keyof InitMessage, 'type' | 'seed' | 'threads' | 'resume' | 'autosaveMs' | 'world'>
  | keyof WorldParams
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false

const coversInit: Same<keyof UniverseOptions, UniverseInitKey> = true

const initKeys: Record<UniverseInitKey, true> = {
  binaries: true,
  bhRule: true,
  cosmos: true,
  envelopeEscapes: true,
  fate: true,
  galaxy: true,
  halos: true,
  keepBirthMass: true,
  planets: true,
  metals: true,
  quasar: true,
  scale: true,
  smbh: true,
  spin: true,
  voidContrast: true,
}

const OPTIONS: UniverseOptions = {
  scale: 1,
  voidContrast: 0.5,
  binaries: true,
  halos: true,
  smbh: true,
  keepBirthMass: true,
  envelopeEscapes: true,
  bhRule: 'vent',
  spin: null,
  quasar: false,
  cosmos: false,
  fate: 'lambda',
  galaxy: 'classic',
  planets: 'ready',
  metals: 'trace',
}

function memoryStorage(): NameStorage & { raw: Map<string, string> } {
  const raw = new Map<string, string>()
  return {
    raw,
    getItem: (key) => raw.get(key) ?? null,
    setItem: (key, value) => {
      raw.set(key, value)
    },
  }
}

function savedWith(fingerprint: string): SavedNames {
  return { v: 1, fingerprint, given: [[4, 'Lighthouse', false]], everGiven: ['Lighthouse'] }
}

describe('save format and names store', () => {
  test('saved names survive a fingerprint change', () => {
    const storage = memoryStorage()
    saveSavedNames(storage, 'lifeborn.names.test', savedWith('stale'))
    expect(loadSavedNames(storage, 'lifeborn.names.test')?.given).toEqual([[4, 'Lighthouse', false]])

    saveSavedNames(storage, 'lifeborn.names.test', savedWith(SIM_FINGERPRINT))
    expect(loadSavedNames(storage, 'lifeborn.names.test')?.given).toEqual([[4, 'Lighthouse', false]])

    const stale = new NameBook(3, savedWith('stale'))
    const fresh = new NameBook(3)
    stale.apply([{ type: 'starBorn', time: 1, subjectId: 4, otherId: -1, x: 0, y: 0, value: 0 }], {
      galaxyNameOfBody: () => undefined,
      heartTitleOf: () => null,
      hostOfSystem: () => undefined,
      massOf: () => undefined,
    })
    fresh.apply([{ type: 'starBorn', time: 1, subjectId: 4, otherId: -1, x: 0, y: 0, value: 0 }], {
      galaxyNameOfBody: () => undefined,
      heartTitleOf: () => null,
      hostOfSystem: () => undefined,
      massOf: () => undefined,
    })
    expect(stale.recordOfBody(4)?.given).toBe('Lighthouse')
    expect(fresh.recordOfBody(4)?.given).toBeUndefined()
  })

  test('a corrupt or unknown saved entry is ignored', () => {
    const storage = memoryStorage()
    storage.setItem('k', '{not json')
    expect(loadSavedNames(storage, 'k')).toBeUndefined()
    storage.setItem('k', JSON.stringify({ v: 2, fingerprint: SIM_FINGERPRINT, given: [], everGiven: [] }))
    expect(loadSavedNames(storage, 'k')).toBeUndefined()
    expect(loadSavedNames(storage, 'missing')).toBeUndefined()
  })

  test('universeKey ignores threads and matches explicit defaults', () => {
    const key = universeKey(2, OPTIONS)
    expect(key).toMatch(/^2\.[0-9a-f]{8}$/)
    expect(universeKey(2, { ...OPTIONS })).toBe(key)
    const withThreads = { ...OPTIONS, threads: 8 } as UniverseOptions
    expect(universeKey(2, withThreads)).toBe(key)
    expect(universeKey(3, OPTIONS)).not.toBe(key)
    expect(universeKey(2, { ...OPTIONS, envelopeEscapes: false })).not.toBe(key)
  })

  test('UniverseOptions covers every universe-changing init field', () => {
    expect(coversInit).toBe(true)
    const universeKeys: string[] = [...UNIVERSE_OPTION_KEYS]
    expect(universeKeys.sort()).toEqual(Object.keys(initKeys).sort())
    expect(Object.keys(OPTIONS).sort()).toEqual(universeKeys.slice().sort())
  })

  test('the fingerprint is the two short goldens joined', () => {
    expect(SIM_FINGERPRINT).toBe('181b544adb96a286.ce3fdfd8fccc515c')
  })
})
