import { describe, expect, test } from 'bun:test'
import { removeIfStale, takeLock, type LockFacts } from '../scripts/shots/lock'
import { STALE_AGE_MS, STALE_RECHECK_MS } from '../scripts/shots/shots.constants'

interface World extends LockFacts {
  lock: { ino: number; mtimeMs: number } | null
  chrome: boolean
  time: number
  slept: number[]
  removed: number
  onSleep(ms: number): void
  tick: (() => void) | null
}

function world(lockAge: number | null, chrome = false): World {
  let ino = 1
  const w: World = {
    lock: lockAge === null ? null : { ino: ino++, mtimeMs: 1_000_000 - lockAge },
    chrome,
    time: 1_000_000,
    slept: [],
    removed: 0,
    onSleep: () => undefined,
    tick: null,
    made: () => w.lock,
    touch: () => {
      w.lock!.mtimeMs = w.time
    },
    every: (_, run) => {
      w.tick = run
      return () => (w.tick = null)
    },
    mkdir: () => {
      if (w.lock !== null) {
        return false
      }
      w.lock = { ino: ino++, mtimeMs: w.time }
      return true
    },
    rmdir: () => {
      w.lock = null
      w.removed++
    },
    chromeRuns: () => w.chrome,
    now: () => w.time,
    sleep: async (ms) => {
      w.time += ms
      w.slept.push(ms)
      w.onSleep(ms)
    },
    say: () => undefined,
  }
  return w
}

describe('shots: browser lock', () => {
  test('an old lock with no Chrome, seen twice 15 s apart, is removed', async () => {
    const w = world(STALE_AGE_MS + 1)
    expect(await removeIfStale('l', w)).toBe(true)
    expect(w.slept).toEqual([STALE_RECHECK_MS])
    expect(w.lock).toBeNull()
  })

  test('a young lock, or one with a Chrome running, stays', async () => {
    expect(await removeIfStale('l', world(STALE_AGE_MS - 1))).toBe(false)
    expect(await removeIfStale('l', world(STALE_AGE_MS + 1, true))).toBe(false)
    expect(await removeIfStale('l', world(null))).toBe(false)
  })

  test('a Chrome that appears, or a new holder, between the two looks keeps it', async () => {
    const chrome = world(STALE_AGE_MS + 1)
    chrome.onSleep = () => (chrome.chrome = true)
    expect(await removeIfStale('l', chrome)).toBe(false)
    const taken = world(STALE_AGE_MS + 1)
    taken.onSleep = () => (taken.lock = { ino: 99, mtimeMs: 0 })
    expect(await removeIfStale('l', taken)).toBe(false)
    expect(taken.removed).toBe(0)
  })

  test('a new holder who takes it while pgrep runs keeps it', async () => {
    const w = world(STALE_AGE_MS + 1)
    let looks = 0
    w.chromeRuns = () => {
      if (++looks === 2) {
        w.lock = { ino: 99, mtimeMs: w.time }
      }
      return false
    }
    expect(await removeIfStale('l', w)).toBe(false)
    expect(w.removed).toBe(0)
    expect(w.lock?.ino).toBe(99)
  })

  test('a lock in use is kept young, so no waiter takes it for stale', async () => {
    const w = world(null)
    const held = await takeLock('l', 1000, w)
    w.time += STALE_AGE_MS + 1
    w.tick!()
    expect(await removeIfStale('l', w)).toBe(false)
    held!.free()
    expect(w.tick).toBeNull()
  })

  test('a lock that is no longer ours is not touched', async () => {
    const w = world(null)
    await takeLock('l', 1000, w)
    w.lock = { ino: 99, mtimeMs: 0 }
    w.tick!()
    expect(w.lock.mtimeMs).toBe(0)
  })

  test('a free lock is taken and given back once', async () => {
    const w = world(null)
    const held = await takeLock('l', 1000, w)
    expect(w.lock).not.toBeNull()
    held!.free()
    held!.free()
    expect(w.removed).toBe(1)
  })

  test('a lock someone else holds is waited for, and given up after the limit', async () => {
    const w = world(0, true)
    expect(await takeLock('l', 10000, w)).toBeNull()
    expect(w.removed).toBe(0)
    expect(w.time).toBeGreaterThanOrEqual(1_010_000)
  })

  test('a lock freed while we wait is taken', async () => {
    const w = world(0, true)
    w.onSleep = () => (w.lock = null)
    expect(await takeLock('l', 10000, w)).not.toBeNull()
  })

  test('a lock that is no longer ours is left alone', async () => {
    const w = world(null)
    const held = await takeLock('l', 1000, w)
    w.lock = { ino: 99, mtimeMs: w.time }
    held!.free()
    expect(w.removed).toBe(0)
  })
})
