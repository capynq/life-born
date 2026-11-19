import { displayName, type NameBookState, type StoryEntry } from '../names/book'
import type { KeyValueStorage } from './db'
import type { SaveRecord, UniverseOptions } from './format'

export const RESUME_FAILED_KEY = 'lifeborn.resumeFailed'

export interface StoryAway {
  name: string
  entry: StoryEntry
}

export function storiesSince(state: NameBookState, sinceSimTime: number): StoryAway[] {
  const found: (StoryAway & { time: number })[] = []
  for (const rec of state.records) {
    if (rec.adoptedAt === undefined) {
      continue
    }
    const name = displayName(rec)
    for (const entry of rec.story) {
      if (entry.time > sinceSimTime) {
        found.push({ name, entry, time: entry.time })
      }
    }
  }
  return found.sort((a, b) => b.time - a.time).map(({ name, entry }) => ({ name, entry }))
}

export function localIndexStorage(): KeyValueStorage {
  return {
    getItem: (key) => {
      try {
        return window.localStorage.getItem(key)
      } catch {
        return null
      }
    },
    setItem: (key, value) => {
      try {
        window.localStorage.setItem(key, value)
      } catch {
        return
      }
    },
    removeItem: (key) => {
      try {
        window.localStorage.removeItem(key)
      } catch {
        return
      }
    },
  }
}

export interface ResumeFailure {
  seed: number
  options: UniverseOptions
}

export function rememberResumeFailure(failure: ResumeFailure): void {
  try {
    window.sessionStorage.setItem(RESUME_FAILED_KEY, JSON.stringify(failure))
  } catch {
    return
  }
}

export function takeResumeFailure(): ResumeFailure | null {
  try {
    const raw = window.sessionStorage.getItem(RESUME_FAILED_KEY)
    window.sessionStorage.removeItem(RESUME_FAILED_KEY)
    if (raw === null) {
      return null
    }
    const parsed = JSON.parse(raw) as ResumeFailure
    return typeof parsed.seed === 'number' && typeof parsed.options === 'object' ? parsed : null
  } catch {
    return null
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function isReadableRecord(record: SaveRecord): boolean {
  const page: unknown = record.page
  if (!isObject(page) || !isObject(page.names) || !Array.isArray(page.names.records)) {
    return false
  }
  if (!isObject(page.away) || !isObject(page.lastSeen) || !isObject(page.view)) {
    return false
  }
  return isObject(record.summary) && isObject(record.snapshot) && isObject(record.host) && Array.isArray(record.host.jetLastAt)
}
