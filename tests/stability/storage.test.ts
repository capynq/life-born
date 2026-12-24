import { afterEach, describe, expect, test } from 'bun:test'
import { browserStorage } from '../../src/ui/storage'

const holder = globalThis as { window?: unknown }
const held = holder.window

afterEach(() => {
  holder.window = held
})

interface Quota {
  full: boolean
  kept: Map<string, string>
}

function withStorage(): Quota {
  const quota: Quota = { full: false, kept: new Map() }
  holder.window = {
    localStorage: {
      getItem: (key: string) => quota.kept.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (quota.full) {
          throw new Error('QuotaExceededError')
        }
        quota.kept.set(key, value)
      },
    },
  }
  return quota
}

describe('full browser storage', () => {
  test('a key reads back what was last set, not the older stored value', () => {
    const quota = withStorage()
    const storage = browserStorage()
    storage.set('k', 'old')
    quota.full = true
    storage.set('k', 'new')
    storage.set('fresh', 'first')
    expect(storage.get('k')).toBe('new')
    expect(storage.get('fresh')).toBe('first')
  })

  test('once a write goes through again, the stored value is read', () => {
    const quota = withStorage()
    const storage = browserStorage()
    quota.full = true
    storage.set('k', 'kept in memory')
    quota.full = false
    storage.set('k', 'stored')
    quota.kept.set('k', 'written by another tab')
    expect(storage.get('k')).toBe('written by another tab')
    expect(storage.get('missing')).toBeNull()
  })
})
