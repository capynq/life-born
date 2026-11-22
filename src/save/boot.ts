import { BINARY, COSMOS_BY_DEFAULT, HALOS, SMBH, STAR_GROWTH, STELLAR, VOID_CONTRAST_DEFAULT, WORLD_SCALE_DEFAULT } from '../config'
import { parseBhRule, parseBinaries, parseBirthMass, parseCosmos, parseEnvelope, parseFate, parseGalaxy, parseHalos, parseMetals, parseParams, parsePlanets, parseQuasar, parseSmbh, parseSpin, parseWorldParams } from '../ui/params'
import { optionsAtRules, SAVE_FORMAT, universeKey, type SaveIndexEntry, type SaveRecord, type UniverseOptions } from './format'

export type BootPlan = { kind: 'fresh'; seed: number; options: UniverseOptions } | { kind: 'resume'; record: SaveRecord; tolerant: boolean }

export function configUniverseDefaults(): UniverseOptions {
  return {
    scale: WORLD_SCALE_DEFAULT,
    voidContrast: VOID_CONTRAST_DEFAULT,
    binaries: BINARY.enabled,
    halos: HALOS.enabled,
    smbh: SMBH.enabled,
    keepBirthMass: STAR_GROWTH.keepBirthMass,
    envelopeEscapes: STELLAR.envelopeEscapes,
    bhRule: SMBH.fullRule === 'decline' ? 'decline' : 'vent',
    spin: null,
    quasar: false,
    cosmos: COSMOS_BY_DEFAULT,
    fate: 'lambda',
    galaxy: 'a',
    metals: 'trace',
  }
}

export function optionsFromSearch(search: string, defaults: UniverseOptions): UniverseOptions {
  const world = parseWorldParams(search)
  const halos = parseHalos(search)
  const cosmos = parseCosmos(search) ?? defaults.cosmos
  const planets = parsePlanets(search) ?? defaults.planets
  return {
    scale: world.scale,
    voidContrast: world.voidContrast,
    binaries: parseBinaries(search) ?? defaults.binaries,
    halos: halos ?? defaults.halos,
    smbh: parseSmbh(search) ?? halos ?? defaults.smbh,
    keepBirthMass: parseBirthMass(search) ?? defaults.keepBirthMass,
    envelopeEscapes: parseEnvelope(search) ?? defaults.envelopeEscapes,
    bhRule: parseBhRule(search) ?? defaults.bhRule,
    spin: parseSpin(search) ?? defaults.spin,
    quasar: parseQuasar(search) ?? defaults.quasar ?? false,
    cosmos,
    fate: cosmos ? (parseFate(search) ?? defaults.fate) : 'lambda',
    galaxy: parseGalaxy(search) ?? defaults.galaxy ?? 'a',
    ...(planets === 'forming' ? { planets } : {}),
    metals: parseMetals(search) ?? defaults.metals ?? 'trace',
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
  return newest(index.filter((entry) => entry.seed === params.seed && universeKey(params.seed, optionsFromSearch(search, optionsAtRules(entry.options, entry.rules))) === entry.key))
}

export function isLoadable(entry: SaveIndexEntry): boolean {
  return entry.format === SAVE_FORMAT
}
