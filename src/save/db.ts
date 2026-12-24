import { entryOf as indexEntryOf, isCurrentSave, type SaveIndexEntry, type SaveRecord, type StoredRecord } from './format'
import { openRecord } from './packed'

export const INDEX_KEY = 'lifeborn.saves'
export const KEEP_UNIVERSES = 3

const DB_NAME = 'lifeborn'
const DB_VERSION = 1
const STORE = 'saves'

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

function wrapDatabase(db: IDBDatabase): SaveStore {
  const run = <T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      const request = action(transaction.objectStore(STORE))
      transaction.oncomplete = () => {
        resolve(request.result)
      }
      transaction.onerror = () => {
        reject(transaction.error)
      }
      transaction.onabort = () => {
        reject(transaction.error)
      }
    })
  return {
    async put(record) {
      await run('readwrite', (store) => store.put(record))
    },
    get(key) {
      return run<StoredRecord | undefined>('readonly', (store) => store.get(key)).then(opened)
    },
    async delete(key) {
      await run('readwrite', (store) => store.delete(key))
    },
    async clear() {
      await run('readwrite', (store) => store.clear())
    },
  }
}

export function openSaveStore(factory: IDBFactory | undefined = defaultFactory()): Promise<SaveStore | null> {
  if (factory === undefined) {
    return Promise.resolve(null)
  }
  return new Promise((resolve) => {
    let request: IDBOpenDBRequest
    try {
      request = factory.open(DB_NAME, DB_VERSION)
    } catch {
      resolve(null)
      return
    }
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: 'key' })
    }
    request.onsuccess = () => {
      resolve(wrapDatabase(request.result))
    }
    request.onerror = () => {
      resolve(null)
    }
    request.onblocked = () => {
      resolve(null)
    }
  })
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

export function writeIndex(storage: KeyValueStorage, entries: readonly SaveIndexEntry[]): void {
  try {
    storage.setItem(INDEX_KEY, JSON.stringify(entries))
  } catch {
    return
  }
}

export interface CommitResult {
  kept: SaveIndexEntry[]
  orphaned: number
}

export async function commitSave(store: SaveStore, storage: KeyValueStorage, record: StoredRecord): Promise<CommitResult> {
  const others = readIndex(storage).filter((entry) => entry.key !== record.key)
  const kept = [indexEntryOf(record), ...others].sort((a, b) => b.savedAt - a.savedAt).slice(0, KEEP_UNIVERSES)
  const keptKeys = new Set(kept.map((entry) => entry.key))
  await store.put(record)
  writeIndex(storage, kept)
  let orphaned = 0
  for (const entry of others) {
    if (!keptKeys.has(entry.key)) {
      await store.delete(entry.key).catch(() => {
        orphaned++
      })
    }
  }
  return { kept, orphaned }
}

export async function forgetAll(store: SaveStore, storage: KeyValueStorage): Promise<void> {
  await store.clear()
  writeIndex(storage, [])
}
