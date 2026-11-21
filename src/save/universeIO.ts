import { commitSave, KEEP_UNIVERSES, readIndex, type KeyValueStorage, type SaveStore } from './db'
import { localIndexStorage, reloadWith, type SavePersistence } from './persist'

export type SaveHandle = Pick<SavePersistence, 'exportNow' | 'store'>
import type { SaveRecord } from './format'
import { readUniverseFile, writeUniverseFile } from './universeFile'

export const EXPORT_WAIT_MS = 4000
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

export async function openUniverseBytes(bytes: Uint8Array, store: SaveStore | null, storage: KeyValueStorage): Promise<OpenResult> {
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
    const ok = window.confirm(`Keeping three saved universes means seed ${oldest.seed}, saved ${new Date(oldest.savedAt).toLocaleString()}, will be removed. Open this file anyway?`)
    if (!ok) {
      return { ok: false, message: `Nothing was opened · seed ${oldest.seed} stays saved` }
    }
  }
  try {
    await commitSave(store, storage, imported)
  } catch {
    return { ok: false, message: 'The universe could not be stored in this browser' }
  }
  return { ok: true, seed: imported.seed }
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
  const result = await openUniverseBytes(bytes, persist.store, localIndexStorage())
  if (!result.ok) {
    return result.message
  }
  reloadWith(`?seed=${result.seed}`)
  return 'Opening'
}
