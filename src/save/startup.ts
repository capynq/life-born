import { parseFate, parseParams } from '../ui/params'
import { MAX_SPEED } from '../ui/speed'
import { begunWith, forgetBegun, noteBegun } from './begun'
import { configUniverseDefaults, goesStraightIn, linkedSeed, optionsFromSearch, saveOffer, type BootPlan, type GameMode, type KeptState, type KeptUniverse, type MenuChoice, type ShowMenu } from './boot'
import { KEEP_UNIVERSES, openSaveStore, readIndex, type SaveStore } from './db'
import { isCurrentSave, type SaveIndexEntry, type UniverseOptions } from './format'
import { downloadRecord, openUniverseBytes, pickUniverseFile } from './universeIO'
import { isReadableRecord, localIndexStorage, reloadWith, takeResumeFailure } from './persist'

export interface StartEnv {
  store: SaveStore | null
  /* What the player chose to play, or what the kept universe is. */
  mode: GameMode
  /* The kept universe that a new one may take the place of, by its key. */
  replaces?: string
  notice: string | null
  /* Told when the first frame of the universe is drawn. */
  onFirstFrame?: () => void
}

export type StartFn = (plan: BootPlan, env: StartEnv) => void

const RANDOM_SEED_RANGE = 4294967296
const MAX_SEED = 4294967295
const LABS: readonly string[] = ['bench', 'profile', 'gravity', 'stellar', 'systems', 'planets']

export function randomSeed(): number {
  return (Math.random() * RANDOM_SEED_RANGE) >>> 0
}

function given(query: URLSearchParams, key: string): string | null {
  const raw = query.get(key)
  return raw === null || raw.trim() === '' ? null : raw
}

export function ignoredParams(search: string): string[] {
  const query = new URLSearchParams(search)
  const notes: string[] = []
  const seed = given(query, 'seed')
  if (seed !== null && !(/^\d+$/.test(seed) && Number(seed) <= MAX_SEED)) {
    notes.push(`Ignored seed=${seed}`)
  }
  const speed = given(query, 'speed')
  if (speed !== null && !(Number.isFinite(Number(speed)) && Number(speed) >= 0 && Number(speed) <= MAX_SPEED)) {
    notes.push(`Ignored speed=${speed}`)
  }
  const fate = given(query, 'fate')
  if (fate !== null && parseFate(search) === undefined) {
    notes.push(`Ignored fate=${fate}`)
  }
  const lab = given(query, 'lab')
  if (lab !== null && !LABS.includes(lab)) {
    notes.push(`Ignored lab=${lab}`)
  }
  return notes
}

function noticeOf(notes: readonly string[]): string | null {
  return notes.length === 0 ? null : notes.join(' · ')
}

/* Looks at the list and the store as they are now: another page may have gone on with it, or let it go. `failed`: the one the simulation would not take. */
async function readKept(key: string, store: SaveStore | null, failed: string | null): Promise<KeptState> {
  const entry = readIndex(localIndexStorage()).find((one) => one.key === key)
  if (entry === undefined) {
    return { kind: 'gone' }
  }
  if (!isCurrentSave(entry)) {
    return { kind: 'otherVersion' }
  }
  const record = store === null ? undefined : await store.get(key).catch(() => undefined)
  if (record !== undefined && !isCurrentSave(record)) {
    return { kind: 'otherVersion' }
  }
  if (record === undefined || !isReadableRecord(record)) {
    return { kind: 'unreadable' }
  }
  return { kind: key === failed ? 'refused' : 'ready', record }
}

/* The one a page would go on with, then the others from the newest; those another version made come last. */
function keptUniverses(first: SaveIndexEntry | null, index: readonly SaveIndexEntry[], store: SaveStore | null, failed: string | null): KeptUniverse[] {
  const others = index.filter((entry) => entry.key !== first?.key).sort((a, b) => b.savedAt - a.savedAt)
  const all = first === null ? others : [first, ...others]
  return [...all.filter(isCurrentSave), ...all.filter((entry) => !isCurrentSave(entry))].map((entry) => ({ entry, read: () => readKept(entry.key, store, failed) }))
}

async function openFile(store: SaveStore | null): Promise<string | null> {
  const bytes = await pickUniverseFile()
  if (bytes === null) {
    return null
  }
  const result = await openUniverseBytes(bytes, store, localIndexStorage())
  if (!result.ok) {
    return result.message
  }
  reloadWith(`?seed=${result.seed}`)
  return null
}

function startChosen(start: StartFn, choice: MenuChoice, fresh: { seed: number; options: UniverseOptions }, env: Pick<StartEnv, 'store' | 'notice'>): void {
  const { mode } = choice
  if (choice.kind === 'continue') {
    forgetBegun()
    start({ kind: 'resume', record: choice.record }, { ...env, mode })
    return
  }
  const { again, replaces } = choice
  const { seed, options } = again ?? fresh
  noteBegun({ seed, mode, replaces })
  start({ kind: 'fresh', seed, options }, { ...env, mode, replaces })
}

/* The labs, the runs and the tools go straight in, and so does a link to a universe no save has while there is room to keep it. Everything else begins with the menu. */
export async function bootSaves(start: StartFn, showMenu: ShowMenu): Promise<void> {
  const search = location.search
  const defaults = configUniverseDefaults()
  const failed = takeResumeFailure()?.key ?? null
  const options = optionsFromSearch(search, defaults)
  const store = await openSaveStore()
  const index = readIndex(localIndexStorage())
  const offer = saveOffer(search, index, defaults)
  const notice = noticeOf(ignoredParams(search))
  if (goesStraightIn(search)) {
    start({ kind: 'fresh', seed: parseParams(search, randomSeed).seed, options }, { store, mode: 'explore', notice })
    return
  }
  const linked = linkedSeed(search)
  const begun = linked === null ? null : begunWith(linked)
  /* A kept universe begun once more is its own save's successor: a reload goes on with the new beginning. */
  const again = offer !== null && begun?.replaces === offer.key
  const isNew = linked !== null && (offer === null || again)
  const mode = begun?.mode ?? 'explore'
  const replaces = index.find((entry) => entry.key === begun?.replaces)?.key
  const room = index.length < KEEP_UNIVERSES || replaces !== undefined
  if (isNew && room && failed === null) {
    start({ kind: 'fresh', seed: linked, options: again ? offer.options : options }, { store, mode, replaces, notice })
    return
  }
  const seed = isNew ? linked : randomSeed()
  const choice = await showMenu({
    kept: keptUniverses(offer, index, store, failed),
    seed,
    asks: !isNew || room ? null : mode,
    openFile: () => openFile(store),
    giveFile: downloadRecord,
  })
  startChosen(start, choice, { seed, options }, { store, notice })
}
