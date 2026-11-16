import type { KeyValueStorage } from './onboarding'

export function browserStorage(): KeyValueStorage {
  const memory = new Map<string, string>()
  return {
    get(key) {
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
      } catch {
        /* storage is unavailable; the in-memory copy keeps this session consistent */
      }
    },
  }
}
