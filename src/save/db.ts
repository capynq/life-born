import { Connection, openDatabase } from './connection'
import { entryOf as indexEntryOf, isCurrentSave, type SaveIndexEntry, type SaveRecord, type StoredRecord } from './format'
import { openRecord } from './packed'

export const INDEX_KEY = 'lifeborn.saves'
export const KEEP_UNIVERSES = 3

export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface SaveStore {
  put(record: StoredRecord): Promise<void>
  get(key: string): Promise<SaveRecord | undefined>
  delete(key: string): Promise<void>
  clear(): Promise<void>
}

function defaultFactory(): IDBFactory | undefined {
  try {
    return typeof indexedDB === 'undefined' ? undefined : indexedDB
  } catch {
    return undefined
  }
}

/* A save of another version is handed back as it lies: the boot refuses it by its format and leaves it. */
async function opened(found: StoredRecord | undefined): Promise<SaveRecord | undefined> {
  return found !== undefined && isCurrentSave(found) ? openRecord(found) : (found as SaveRecord | undefined)
}

function storeOf(connection: Connection): SaveStore {
  return {
    async put(record) {
      await connection.run('readwrite', (store) => store.put(record))
    },
    get(key) {
      return connection.run<StoredRecord | undefined>('readonly', (store) => store.get(key)).then(opened)
    },
    async delete(key) {
      await connection.run('readwrite', (store) => store.delete(key))
    },
    async clear() {
      await connection.run('readwrite', (store) => store.clear())
    },
  }
}

export async function openSaveStore(factory: IDBFactory | undefined = defaultFactory()): Promise<SaveStore | null> {
  if (factory === undefined) {
    return null
  }
  const db = await openDatabase(factory)
  return db === null ? null : storeOf(new Connection(factory, db))
}

export function memorySaveStore(): SaveStore {
  const records = new Map<string, StoredRecord>()
  const copy = ({ packed, ...rest }: StoredRecord): StoredRecord => ({ ...structuredClone(rest), packed })
  return {
    async put(record) {
      records.set(record.key, copy(record))
    },
    async get(key) {
      const found = records.get(key)
      return found === undefined ? undefined : opened(copy(found))
    },
    async delete(key) {
      records.delete(key)
    },
    async clear() {
      records.clear()
    },
  }
}

export function memoryStorage(): KeyValueStorage {
  const values = new Map<string, string>()
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value)
    },
    removeItem: (key) => {
      values.delete(key)
    },
  }
}

function isIndexEntry(value: unknown): value is SaveIndexEntry {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const entry = value as Record<string, unknown>
  return (
    typeof entry.key === 'string' &&
    typeof entry.seed === 'number' &&
    typeof entry.savedAt === 'number' &&
    typeof entry.steps === 'number' &&
    typeof entry.format === 'number' &&
    typeof entry.fingerprint === 'string' &&
    typeof entry.options === 'object' &&
    entry.options !== null &&
    typeof entry.summary === 'object' &&
    entry.summary !== null
  )
}

export function readIndex(storage: KeyValueStorage): SaveIndexEntry[] {
  try {
    const raw = storage.getItem(INDEX_KEY)
    if (raw === null) {
      return []
    }
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isIndexEntry) : []
  } catch {
    return []
  }
}

/* False when the list could not be written: it is then as it was. */
export function writeIndex(storage: KeyValueStorage, entries: readonly SaveIndexEntry[]): boolean {
  try {
    storage.setItem(INDEX_KEY, JSON.stringify(entries))
    return true
  } catch {
    return false
  }
}

/* `stored` is false when the record would have cost a kept universe that nobody gave up. */
export interface CommitResult {
  stored: boolean
  orphaned: number
}

/* The kept universe that has to go for `key`: null when none has to, undefined when nobody gave up the one it would cost. */
function givenUp(index: readonly SaveIndexEntry[], key: string, replaces: string | undefined): string | null | undefined {
  if (index.some((entry) => entry.key === key)) {
    return replaces === key ? null : undefined
  }
  return index.length < KEEP_UNIVERSES ? null : index.find((entry) => entry.key === replaces)?.key
}

/* Keeps a universe. Nothing kept is ever lost unasked: `replaces` names the one save that may go for it, which for a universe that is saved again is its own. */
export async function commitSave(store: SaveStore, storage: KeyValueStorage, record: StoredRecord, replaces?: string): Promise<CommitResult> {
  if (givenUp(readIndex(storage), record.key, replaces) === undefined) {
    return { stored: false, orphaned: 0 }
  }
  await store.put(record)
  /* Another page may have kept one meanwhile. */
  const index = readIndex(storage)
  const goes = givenUp(index, record.key, replaces)
  const listed = index.some((entry) => entry.key === record.key)
  if (goes === undefined) {
    if (!listed) {
      await store.delete(record.key)
    }
    return { stored: false, orphaned: 0 }
  }
  const others = index.filter((entry) => entry.key !== record.key && entry.key !== goes)
  const written = writeIndex(storage, [indexEntryOf(record), ...others].sort((a, b) => b.savedAt - a.savedAt))
  /* A new universe that is not on the list could never be opened, so nothing may go for it. */
  if (!written && !listed) {
    await store.delete(record.key)
    throw new Error('The list of saved universes could not be written')
  }
  const orphaned = goes === null ? 0 : await store.delete(goes).then(() => 0, () => 1)
  return { stored: true, orphaned }
}

export async function forgetAll(store: SaveStore, storage: KeyValueStorage): Promise<void> {
  await store.clear()
  writeIndex(storage, [])
}
