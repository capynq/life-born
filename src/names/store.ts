import type { SavedNames } from './book'

export interface NameStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

function isGivenEntry(value: unknown): boolean {
  return Array.isArray(value) && value.length === 3 && typeof value[0] === 'number' && typeof value[1] === 'string' && typeof value[2] === 'boolean'
}

function isBodyEntry(value: unknown): boolean {
  return Array.isArray(value) && value.length === 2 && typeof value[0] === 'string' && typeof value[1] === 'string'
}

function isSavedNames(value: unknown): value is SavedNames {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const candidate = value as Record<string, unknown>
  return (
    candidate.v === 1 &&
    typeof candidate.fingerprint === 'string' &&
    Array.isArray(candidate.given) &&
    candidate.given.every(isGivenEntry) &&
    Array.isArray(candidate.everGiven) &&
    candidate.everGiven.every((name) => typeof name === 'string') &&
    (candidate.bodies === undefined || (Array.isArray(candidate.bodies) && candidate.bodies.every(isBodyEntry)))
  )
}

export function loadSavedNames(storage: NameStorage, key: string): SavedNames | undefined {
  let raw: string | null
  try {
    raw = storage.getItem(key)
  } catch {
    return undefined
  }
  if (raw === null) {
    return undefined
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return undefined
  }
  if (!isSavedNames(parsed)) {
    return undefined
  }
  return parsed
}

export function saveSavedNames(storage: NameStorage, key: string, names: SavedNames): boolean {
  try {
    storage.setItem(key, JSON.stringify(names))
    return true
  } catch {
    return false
  }
}
