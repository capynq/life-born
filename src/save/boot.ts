import { VOID_CONTRAST_DEFAULT, WORLD_SCALE_DEFAULT } from '../config'
import { parseFate, parseParams, parseSpin, parseWorldParams } from '../ui/params'
import { universeKey, type GameMode, type SaveIndexEntry, type SaveRecord, type UniverseOptions } from './format'

export type BootPlan = { kind: 'fresh'; seed: number; options: UniverseOptions } | { kind: 'resume'; record: SaveRecord }

export type { GameMode } from './format'

/* `refused`: the simulation would not go on with it a moment ago. `gone`: another page has let it go meanwhile. */
export type KeptState = { kind: 'ready' | 'refused'; record: SaveRecord } | { kind: 'otherVersion' | 'unreadable' | 'gone' }

/* A universe this browser keeps. Its entry is known at once; `read` looks at the store anew each time. */
export interface KeptUniverse {
  entry: SaveIndexEntry
  read: () => Promise<KeptState>
}

export interface MenuOffer {
  /* The one a page would go on with first, then the others from the newest; those another version made last. */
  kept: readonly KeptUniverse[]
  /* The seed a new universe would begin from. */
  seed: number
  /* A link to a new universe while there is no room for one: the menu opens on the question, for this mode. */
  asks: GameMode | null
  /* Asks for a universe file and opens it, which reloads the page. Otherwise the reason it did not, or null when none was picked. */
  openFile: () => Promise<string | null>
  /* Gives a kept universe out as a file. */
  giveFile: (record: SaveRecord) => Promise<void>
}

/* `replaces`: the kept universe the player gave up for the new one, by its key. `again`: the new one is this kept one from its beginning. */
export type MenuChoice = { kind: 'new'; mode: GameMode; replaces?: string; again?: SaveIndexEntry } | { kind: 'continue'; mode: GameMode; record: SaveRecord }

/* The start menu, handed in by the page. */
export type ShowMenu = (offer: MenuOffer) => Promise<MenuChoice>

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

/* The labs, the runs and the tools go straight in. */
export function goesStraightIn(search: string): boolean {
  const params = parseParams(search, () => Number.NaN)
  return params.lab !== null || params.autobang || new URLSearchParams(search).get('resume') === '0'
}

/* The seed a link names, or null. */
export function linkedSeed(search: string): number | null {
  const { seed } = parseParams(search, () => Number.NaN)
  return Number.isNaN(seed) ? null : seed
}

export function saveOffer(search: string, index: readonly SaveIndexEntry[], defaults: UniverseOptions): SaveIndexEntry | null {
  if (goesStraightIn(search)) {
    return null
  }
  const params = parseParams(search, () => Number.NaN)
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
