/* Just enough of IndexedDB for one store: transactions run one after another, each in a turn of its own. */
export function fakeIdb() {
  const data = new Map<string, unknown>()
  const fake = {
    data,
    broken: false,
    factory: {
      open(): object {
        const request: { result?: unknown; error?: Error; onsuccess?: () => void; onerror?: () => void } = {}
        setTimeout(() => {
          if (fake.broken) {
            request.error = new Error('no store here')
            request.onerror?.()
          } else {
            request.result = db
            request.onsuccess?.()
          }
        })
        return request
      },
    },
  }
  const db = {
    transaction() {
      const due: (() => void)[] = []
      const add = (act: () => unknown) => {
        const request: { result?: unknown } = {}
        due.push(() => {
          request.result = act()
        })
        return request
      }
      const store = {
        get: (key: string) => add(() => data.get(key)),
        put: (value: unknown, key: string) => add(() => void data.set(key, value)),
        delete: (key: string) => add(() => void data.delete(key)),
      }
      const transaction: { objectStore: () => typeof store; oncomplete?: () => void } = { objectStore: () => store }
      setTimeout(() => {
        due.forEach((run) => run())
        transaction.oncomplete?.()
      })
      return transaction
    },
    close() {},
  }
  return fake
}
