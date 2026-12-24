import { VOID_CONTRAST_DEFAULT, WORLD_SCALE_DEFAULT } from '../config'
import { parseFate, parseParams, parseSpin, parseWorldParams } from '../ui/params'
import { universeKey, type SaveIndexEntry, type SaveRecord, type UniverseOptions } from './format'

export type BootPlan = { kind: 'fresh'; seed: number; options: UniverseOptions } | { kind: 'resume'; record: SaveRecord }

export function configUniverseDefaults(): UniverseOptions {
  return {
    scale: WORLD_SCALE_DEFAULT,
    voidContrast: VOID_CONTRAST_DEFAULT,
    spin: null,
    fate: 'lambda',
  }
}

export function optionsFromSearch(search: string, defaults: UniverseOptions): UniverseOptions {
  const world = parseWorldParams(search)
  return {
    scale: world.scale,
    voidContrast: world.voidContrast,
    spin: parseSpin(search) ?? defaults.spin,
    fate: parseFate(search) ?? defaults.fate,
  }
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
    index.filter((entry) => entry.seed === params.seed && universeKey(params.seed, optionsFromSearch(search, entry.options)) === universeKey(params.seed, entry.options)),
  )
}
