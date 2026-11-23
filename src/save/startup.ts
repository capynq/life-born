import { parseFate, parseParams } from '../ui/params'
import { MAX_SPEED } from '../ui/speed'
import { showWelcome, type WelcomeChoice, type WelcomeView } from '../ui/welcome'
import { awayNote } from './away'
import { configUniverseDefaults, isLegacyUniverse, isLoadable, LEGACY_UNIVERSE_NOTICE, optionsFromSearch, saveOffer, type BootPlan } from './boot'
import { openSaveStore, readIndex, type SaveStore } from './db'
import type { SaveRecord } from './format'
import { isOlderUniverse, upgradeRecord } from './migrate'
import { downloadRecord, openUniverseBytes, pickUniverseFile } from './universeIO'
import { isReadableRecord, localIndexStorage, readLeftAt, reloadWith, storiesSince, takeResumeFailure } from './persist'

export interface StartEnv {
  store: SaveStore | null
  notice: string | null
}

export type StartFn = (plan: BootPlan, env: StartEnv) => void

const RANDOM_SEED_RANGE = 4294967296
const MAX_SEED = 4294967295
const LABS: readonly string[] = ['bench', 'profile', 'gravity', 'stellar', 'systems', 'planets']
const RESUME_FAILED_NOTICE = 'That saved universe could not be resumed · it began again from the same seed'
const OLDER_RULES_NOTE = 'This universe was saved by an older version of Life-Born and continues under the current rules.'

async function welcomeChoice(view: WelcomeView, record: SaveRecord | undefined, store: SaveStore | null): Promise<WelcomeChoice> {
  let current = view
  for (;;) {
    const choice = await showWelcome(uiRoot(), current)
    if (choice === 'export') {
      if (record !== undefined) {
        await downloadRecord(record)
      }
      continue
    }
    if (choice !== 'open') {
      return choice
    }
    const bytes = await pickUniverseFile()
    if (bytes === null) {
      continue
    }
    const result = await openUniverseBytes(bytes, store, localIndexStorage())
    if (result.ok) {
      reloadWith(`?seed=${result.seed}`)
      return 'open'
    }
    current = { ...current, lines: [...view.lines, result.message] }
  }
}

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

function noticeOf(notes: readonly string[], extra: string | null): string | null {
  const all = extra === null ? notes : [extra, ...notes]
  return all.length === 0 ? null : all.join(' · ')
}

function uiRoot(): HTMLElement {
  const root = document.getElementById('ui')
  if (root === null) {
    throw new Error('Missing #ui')
  }
  return root
}

export async function bootSaves(start: StartFn): Promise<void> {
  const search = location.search
  const defaults = configUniverseDefaults()
  const notes = ignoredParams(search)
  const failure = takeResumeFailure()
  if (failure !== null) {
    start({ kind: 'fresh', seed: failure.seed, options: failure.options }, { store: await openSaveStore(), notice: noticeOf(notes, RESUME_FAILED_NOTICE) })
    return
  }
  const params = parseParams(search, randomSeed)
  const options = optionsFromSearch(search, defaults)
  const store = await openSaveStore()
  const offer = saveOffer(search, readIndex(localIndexStorage()), defaults)
  if (offer === null) {
    start({ kind: 'fresh', seed: params.seed, options }, { store, notice: noticeOf(notes, null) })
    return
  }
  if (isLegacyUniverse(offer)) {
    start({ kind: 'fresh', seed: params.seed, options }, { store, notice: noticeOf(notes, LEGACY_UNIVERSE_NOTICE) })
    return
  }
  const loadable = isLoadable(offer)
  const stored = loadable && store !== null ? await store.get(offer.key).catch(() => undefined) : undefined
  const record = stored !== undefined && isReadableRecord(stored) ? stored : undefined
  if (loadable && record !== undefined) {
    const tolerant = isOlderUniverse(record)
    const upgraded = upgradeRecord(record).record
    const away = awayNote({
      nowMs: Date.now(),
      savedAt: record.savedAt,
      leftAt: readLeftAt(offer.key),
      summary: { ...record.summary, epochTime: record.snapshot.epochElapsed ?? record.summary.epochTime },
      tally: record.page.away,
      stories: storiesSince(record.page.names, record.page.lastSeen.simTime),
      savedSpeed: record.page.view.speed,
    })
    const lines = tolerant ? [...away.lines, OLDER_RULES_NOTE] : away.lines
    const choice = await welcomeChoice({ heading: away.heading, lines, canContinue: true, seed: offer.seed, exportable: true }, record, store)
    if (choice === 'open') {
      return
    }
    if (choice === 'continue') {
      start({ kind: 'resume', record: upgraded, tolerant }, { store, notice: noticeOf(notes, null) })
      return
    }
    start({ kind: 'fresh', seed: randomSeed(), options }, { store, notice: noticeOf(notes, null) })
    return
  }
  const lines = loadable ? ['This saved universe could not be read.'] : ['This saved universe is in a format this version of Life-Born cannot read.']
  const choice = await welcomeChoice({ heading: 'Welcome back', lines, canContinue: false, seed: offer.seed }, undefined, store)
  if (choice === 'open') {
    return
  }
  if (choice === 'again') {
    start({ kind: 'fresh', seed: offer.seed, options: offer.options }, { store, notice: noticeOf(notes, null) })
    return
  }
  start({ kind: 'fresh', seed: randomSeed(), options }, { store, notice: noticeOf(notes, null) })
}
