import type { KeyValueStorage } from './onboarding'

export function browserStorage(): KeyValueStorage {
  const memory = new Map<string, string>()
  /* Keys whose last write the browser refused (full or unavailable): the stored value is older than the one in memory. */
  const unstored = new Set<string>()
  return {
    get(key) {
      if (unstored.has(key)) {
        return memory.get(key) ?? null
      }
      try {
        return window.localStorage.getItem(key)
      } catch {
        return memory.get(key) ?? null
      }
    },
    set(key, value) {
      memory.set(key, value)
      try {
        window.localStorage.setItem(key, value)
        unstored.delete(key)
      } catch {
        unstored.add(key)
      }
    },
  }
}
