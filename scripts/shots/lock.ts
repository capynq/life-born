import { execFileSync } from 'node:child_process'
import { mkdirSync, rmdirSync, statSync, utimesSync } from 'node:fs'
import { dirname } from 'node:path'
import { HEADLESS_PATTERN, LOCK_POLL_MS, LOCK_SAY_MS, LOCK_TOUCH_MS, STALE_AGE_MS, STALE_RECHECK_MS } from './shots.constants'

export interface LockFacts {
  made(dir: string): { ino: number; mtimeMs: number } | null
  mkdir(dir: string): boolean
  rmdir(dir: string): void
  touch(dir: string): void
  every(ms: number, run: () => void): () => void
  chromeRuns(): boolean
  now(): number
  sleep(ms: number): Promise<void>
  say(line: string): void
}

export interface Held {
  free(): void
}

const chromeRuns = (): boolean => {
  try {
    return execFileSync('pgrep', ['-f', HEADLESS_PATTERN]).toString().trim() !== ''
  } catch (error) {
    /* pgrep exits 1 when nothing matches; any other failure means we do not know, so a Chrome is assumed. */
    return (error as { status?: number }).status !== 1
  }
}

const machine: LockFacts = {
  made: (dir) => {
    try {
      const { ino, mtimeMs } = statSync(dir)
      return { ino, mtimeMs }
    } catch {
      return null
    }
  },
  mkdir: (dir) => {
    mkdirSync(dirname(dir), { recursive: true })
    try {
      mkdirSync(dir)
      return true
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
        return false
      }
      throw error
    }
  },
  rmdir: (dir) => rmdirSync(dir),
  touch: (dir) => {
    const now = new Date()
    try {
      utimesSync(dir, now, now)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error
      }
    }
  },
  every: (ms, run) => {
    const timer = setInterval(run, ms)
    return () => clearInterval(timer)
  },
  chromeRuns,
  now: () => Date.now(),
  sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
  say: (line) => console.log(line),
}

/* The rule of scripts/CLAUDE.md: older than 90 s and no headless Chrome, twice, 15 s apart. Removes it only then. */
export async function removeIfStale(dir: string, facts: LockFacts = machine): Promise<boolean> {
  const old = (): { ino: number } | null => {
    const lock = facts.made(dir)
    return lock !== null && facts.now() - lock.mtimeMs > STALE_AGE_MS ? lock : null
  }
  /* pgrep takes a while and the lock can change hands meanwhile, so the holder is read again after it. */
  const stale = (): { ino: number } | null => (old() !== null && !facts.chromeRuns() ? old() : null)
  const first = stale()
  if (first === null) {
    return false
  }
  await facts.sleep(STALE_RECHECK_MS)
  if (stale()?.ino !== first.ino) {
    return false
  }
  try {
    facts.rmdir(dir)
  } catch {
    return false
  }
  facts.say(`removed a stale browser lock: ${dir}`)
  return true
}

/* Waits politely for the lock; null when it could not be had in time. */
export async function takeLock(dir: string, waitMs: number, facts: LockFacts = machine): Promise<Held | null> {
  const began = facts.now()
  let said = -Infinity
  for (;;) {
    if (facts.mkdir(dir)) {
      const mine = facts.made(dir)?.ino
      const ours = (): boolean => facts.made(dir)?.ino === mine
      /* The stale rule looks for Google Chrome only, so a lock in use is kept young: a turn of another browser is safe too. */
      const stopTouching = facts.every(LOCK_TOUCH_MS, () => {
        if (ours()) {
          facts.touch(dir)
        }
      })
      let held = true
      return {
        free: () => {
          stopTouching()
          if (held && ours()) {
            facts.rmdir(dir)
          }
          held = false
        },
      }
    }
    if (await removeIfStale(dir, facts)) {
      continue
    }
    if (facts.now() - began >= waitMs) {
      return null
    }
    if (facts.now() - said >= LOCK_SAY_MS) {
      said = facts.now()
      facts.say(`waiting for the browser lock ${dir}`)
    }
    await facts.sleep(LOCK_POLL_MS)
  }
}
