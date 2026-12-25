import { MADE_DB } from './ready.constants'

function opened(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(MADE_DB.name, MADE_DB.version)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(MADE_DB.store)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('the store of the next universe is blocked'))
  })
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await opened()
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(MADE_DB.store, mode)
      const request = action(transaction.objectStore(MADE_DB.store))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

/* The one universe kept for the next new Story, packed. */
export const putMade = (packed: Uint8Array): Promise<unknown> => run('readwrite', (store) => store.put(packed, MADE_DB.key))
export const readMade = (): Promise<Uint8Array | undefined> => run('readonly', (store) => store.get(MADE_DB.key) as IDBRequest<Uint8Array | undefined>)
/* Read and deleted in one transaction, so that of two tabs only one gets it. */
export const takePacked = (): Promise<Uint8Array | undefined> =>
  run('readwrite', (store) => {
    const request = store.get(MADE_DB.key) as IDBRequest<Uint8Array | undefined>
    store.delete(MADE_DB.key)
    return request
  })
