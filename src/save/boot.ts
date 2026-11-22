import { STAR_GROWTH, STELLAR, VOID_CONTRAST_DEFAULT, WORLD_SCALE_DEFAULT } from '../config'
import { parseBirthMass, parseEnvelope, parseFate, parseParams, parseSpin, parseWorldParams } from '../ui/params'
import { isLegacyKey, SAVE_FORMAT, universeKey, withoutRemovedOptions, type SaveIndexEntry, type SaveRecord, type UniverseOptions } from './format'

export type BootPlan = { kind: 'fresh'; seed: number; options: UniverseOptions } | { kind: 'resume'; record: SaveRecord; tolerant: boolean }

export const LEGACY_UNIVERSE_NOTICE = 'That saved universe was made in the old, non-expanding Life-Born and cannot continue · a new universe began'

export function configUniverseDefaults(): UniverseOptions {
  return {
    scale: WORLD_SCALE_DEFAULT,
    voidContrast: VOID_CONTRAST_DEFAULT,
    keepBirthMass: STAR_GROWTH.keepBirthMass,
    envelopeEscapes: STELLAR.envelopeEscapes,
    spin: null,
    fate: 'lambda',
  }
}

export function optionsFromSearch(search: string, defaults: UniverseOptions): UniverseOptions {
  const world = parseWorldParams(search)
  return {
    scale: world.scale,
    voidContrast: world.voidContrast,
    keepBirthMass: parseBirthMass(search) ?? defaults.keepBirthMass,
    envelopeEscapes: parseEnvelope(search) ?? defaults.envelopeEscapes,
    spin: parseSpin(search) ?? defaults.spin,
    fate: parseFate(search) ?? defaults.fate,
  }
}

/* A save of the legacy universe cannot be resumed: the expanding box is the only universe now. */
export function isLegacyUniverse(entry: Pick<SaveIndexEntry, 'key'>): boolean {
  return isLegacyKey(entry.key)
}

function newest(index: readonly SaveIndexEntry[]): SaveIndexEntry | null {
  return [...index].sort((a, b) => b.savedAt - a.savedAt)[0] ?? null
}

export function saveOffer(search: string, index: readonly SaveIndexEntry[], defaults: UniverseOptions): SaveIndexEntry | null {
  const params = parseParams(search, () => Number.NaN)
  if (params.lab !== null || params.autobang || new URLSearchParams(search).get('resume') === '0') {
    return null
  }
  if (Number.isNaN(params.seed)) {
    return newest(index)
  }
  const options = optionsFromSearch(search, defaults)
  const key = universeKey(params.seed, options)
  const exact = index.find((entry) => entry.key === key)
  if (exact !== undefined) {
    return exact
  }
  return newest(
    index.filter((entry) => {
      const entryOptions = withoutRemovedOptions(entry.options)
      return entry.seed === params.seed && universeKey(params.seed, optionsFromSearch(search, entryOptions)) === universeKey(params.seed, entryOptions)
    }),
  )
}

export function isLoadable(entry: SaveIndexEntry): boolean {
  return entry.format === SAVE_FORMAT
}
