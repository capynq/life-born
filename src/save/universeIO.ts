import { commitSave, KEEP_UNIVERSES, readIndex, type KeyValueStorage, type SaveStore } from './db'
import { localIndexStorage, reloadWith, type SavePersistence } from './persist'

export type SaveHandle = Pick<SavePersistence, 'exportNow' | 'store' | 'hold'>
import type { SaveRecord } from './format'
import { packRecord } from './packed'
import { readUniverseFile, writeUniverseFile } from './universeFile'
import { askReplace, type ReplaceOldest } from '../ui/replacePanel'

const REVOKE_MS = 60000

export type OpenResult = { ok: true; seed: number } | { ok: false; message: string }

export function downloadUniverse(bytes: Uint8Array, seed: number): void {
  const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `life-born-seed-${seed}.lifeborn`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => {
    URL.revokeObjectURL(url)
  }, REVOKE_MS)
}

export function pickUniverseFile(): Promise<Uint8Array | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.lifeborn'
    input.addEventListener('change', () => {
      const file = input.files?.[0]
      if (file === undefined) {
        resolve(null)
        return
      }
      file.arrayBuffer().then(
        (buffer) => {
          resolve(new Uint8Array(buffer))
        },
        () => {
          resolve(null)
        },
      )
    })
    input.addEventListener('cancel', () => {
      resolve(null)
    })
    input.click()
  })
}

export async function openUniverseBytes(
  bytes: Uint8Array,
  store: SaveStore | null,
  storage: KeyValueStorage,
  ask: (oldest: ReplaceOldest) => Promise<boolean> = askReplace,
): Promise<OpenResult> {
  let record
  try {
    record = await readUniverseFile(bytes)
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'This file could not be opened' }
  }
  if (store === null) {
    return { ok: false, message: 'Saved universes are blocked in this browser, so this file cannot be opened' }
  }
  const index = readIndex(storage)
  const imported = { ...record, savedAt: Date.now() }
  const replaced = index.some((entry) => entry.key === imported.key)
  if (!replaced && index.length >= KEEP_UNIVERSES) {
    const oldest = [...index].sort((a, b) => a.savedAt - b.savedAt)[0]
    if (!(await ask(oldest))) {
      return { ok: false, message: `Nothing was opened · seed ${oldest.seed} stays saved` }
    }
  }
  try {
    await commitSave(store, storage, packRecord(imported))
  } catch {
    return { ok: false, message: 'The universe could not be stored in this browser' }
  }
  return { ok: true, seed: imported.seed }
}

/* This page's saves stop, and the one being written is waited for, before the file goes into the store; they go on again only if it did not get there. */
export async function openOverSaves(bytes: Uint8Array, persist: SaveHandle, storage: KeyValueStorage, ask?: (oldest: ReplaceOldest) => Promise<boolean>): Promise<OpenResult> {
  await persist.hold(true)
  let stored = false
  try {
    const result = await openUniverseBytes(bytes, persist.store, storage, ask)
    stored = result.ok
    return result
  } finally {
    if (!stored) {
      persist.hold(false)
    }
  }
}

export async function downloadRecord(record: SaveRecord): Promise<void> {
  downloadUniverse(await writeUniverseFile(record), record.seed)
}

export async function exportCurrentUniverse(persist: SaveHandle): Promise<string> {
  const record = await persist.exportNow()
  if (record === null) {
    return 'Nothing to export yet · try again in a moment'
  }
  await downloadRecord(record)
  return 'Exported'
}

export async function openUniverseFromPicker(persist: SaveHandle): Promise<string> {
  const bytes = await pickUniverseFile()
  if (bytes === null) {
    return ''
  }
  const result = await openOverSaves(bytes, persist, localIndexStorage())
  if (!result.ok) {
    return result.message
  }
  reloadWith(`?seed=${result.seed}`)
  return 'Opening'
}
