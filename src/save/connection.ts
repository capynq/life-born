const DB_NAME = 'lifeborn'
const DB_VERSION = 1
const STORE = 'saves'

export function openDatabase(factory: IDBFactory): Promise<IDBDatabase | null> {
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
      resolve(request.result)
    }
    request.onerror = () => {
      resolve(null)
    }
    request.onblocked = () => {
      resolve(null)
    }
  })
}

/* The one holder of the open database. A connection that ends (the browser closes it, or another tab needs a newer version) is opened again by the next use. */
export class Connection {
  private readonly factory: IDBFactory
  private db: IDBDatabase | null = null
  private opening: Promise<IDBDatabase> | null = null

  constructor(factory: IDBFactory, db: IDBDatabase) {
    this.factory = factory
    this.hold(db)
  }

  run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const held = this.db
    if (held !== null) {
      try {
        return transact(held, mode, action)
      } catch {
        held.close()
        this.drop(held)
      }
    }
    return this.reopen().then((db) => transact(db, mode, action))
  }

  private hold(db: IDBDatabase): void {
    this.db = db
    db.onversionchange = () => {
      db.close()
      this.drop(db)
    }
    db.onclose = () => {
      this.drop(db)
    }
  }

  private drop(db: IDBDatabase): void {
    if (this.db === db) {
      this.db = null
    }
  }

  private reopen(): Promise<IDBDatabase> {
    this.opening ??= openDatabase(this.factory).then((db) => {
      this.opening = null
      if (db === null) {
        throw new Error('Life-Born: the save database could not be opened again')
      }
      this.hold(db)
      return db
    })
    return this.opening
  }
}

/* Throws at once on a connection that is closing, and rejects when the transaction fails. */
function transact<T>(db: IDBDatabase, mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const transaction = db.transaction(STORE, mode)
  return new Promise<T>((resolve, reject) => {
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
}
