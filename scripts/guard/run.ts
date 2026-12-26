import { existsSync, realpathSync } from 'node:fs'
import { getPriority, setPriority } from 'node:os'
import { stepsAside, type Asked } from './args'
import { book, type Place } from './budget'
import { BUDGET_GB, DEPTH_ENV, EXIT, GB_ENV, GUARD_ENV, MOST_DEPTH, RETRY_MS, SIGNAL_GRACE_MS, gbText, goneText } from './guard.constants'
import { leash } from './leash'
import { readMachine } from './machine'
import { sampled } from './native'
import { watch } from './watch'

/* One command under the guard: a place in the budget, a process group of its own, watched until the last of it has ended. Its streams are untouched. */

export interface Guarded extends Asked {
  folder: string
}

export const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const

/* Under a guard that still runs, a second one books nothing. */
export function nested(env: Record<string, string | undefined> = process.env): boolean {
  const outer = Number(env[GUARD_ENV])
  if (!outer) return false
  try {
    process.kill(outer, 0)
    return true
  } catch {
    return false
  }
}

const say = (line: string): void => void process.stderr.write(`guard: ${line}\n`)

const depth = (): number => Number(process.env[DEPTH_ENV]) || 0
const deeper = (): Record<string, string> => ({ [DEPTH_ENV]: String(depth() + 1) })

/* What stops a guard before anything else: too many of them around it, or no folder to run in. */
function barred(asked: Guarded): boolean {
  const why = depth() >= MOST_DEPTH ? `${depth()} guards stand around this one, and ${MOST_DEPTH} is the most` : existsSync(asked.folder) ? null : goneText(asked.folder)
  if (why !== null) say(`not started: ${why}`)
  return why !== null
}

function start(asked: Guarded, extra: Record<string, string>, detached: boolean): Bun.Subprocess | null {
  try {
    return Bun.spawn(asked.command, { cwd: asked.folder, env: { ...process.env, ...extra }, stdin: 'inherit', stdout: 'inherit', stderr: 'inherit', detached })
  } catch (error) {
    say(`cannot start ${asked.command[0]}: ${(error as Error).message}`)
    return null
  }
}

/* Run as it is, in this group, so a Ctrl-C reaches the command by itself; it is waited for. */
async function through(asked: Guarded): Promise<number> {
  const child = start(asked, deeper(), false)
  if (!child) return EXIT.missing
  process.on('SIGINT', () => {})
  for (const signal of ['SIGTERM', 'SIGHUP'] as const) process.on(signal, () => child.kill(signal))
  return child.exited
}

async function place(asked: Guarded): Promise<Place | null> {
  const want = { gb: asked.gb, command: asked.command, folder: realpathSync(asked.folder) }
  const until = Date.now() + asked.wait * 1000
  for (let first = true; ; first = false) {
    const got = await book(want, readMachine)
    if (!('refused' in got)) return got
    if (asked.gb > BUDGET_GB || Date.now() >= until) {
      say(`not started: ${got.refused}`)
      return null
    }
    if (first) say(`waiting up to ${asked.wait} s: ${got.refused}`)
    await Bun.sleep(RETRY_MS)
  }
}

async function supervised(asked: Guarded, mine: Place): Promise<number> {
  /* Until the command is there to hand them to, a signal is kept. */
  const early: NodeJS.Signals[] = []
  const to: { pass: (signal: NodeJS.Signals) => void } = { pass: (signal) => void early.push(signal) }
  for (const signal of SIGNALS) process.on(signal, () => to.pass(signal))
  /* First, so that the command never runs with nothing to end it. */
  const kept = leash()
  const began = Date.now()
  const child = start(asked, { [GUARD_ENV]: String(process.pid), [GB_ENV]: String(asked.gb), ...deeper() }, true)
  if (!child) {
    kept.loose()
    return EXIT.missing
  }
  kept.tie(child.pid)
  if (asked.nice > getPriority()) {
    try {
      setPriority(child.pid, asked.nice)
    } catch {
      /* Ended already. */
    }
  }
  mine.adopt(child.pid)
  const watched = watch(child.pid, asked, asked.folder)
  /* As a terminal would: to the command's group, so that what it put out of reach stays so. */
  to.pass = (signal) => {
    try {
      process.kill(-child.pid, signal)
    } catch {
      /* The group is gone. */
    }
    setTimeout(() => watched.end(0), SIGNAL_GRACE_MS).unref()
  }
  for (const signal of early) to.pass(signal)
  const code = await child.exited
  const left = await watched.close()
  kept.loose()
  if (left > 0 && watched.code() === null) say(`ended ${left} ${left === 1 ? 'process' : 'processes'} the command left running`)
  const { all, one, count } = watched.peak()
  say(`done, ${Math.round((Date.now() - began) / 1000)} s, at most ${gbText(all)} (one process ${gbText(one)}), ${count} at once`)
  return watched.code() ?? code
}

export async function guard(asked: Guarded): Promise<number> {
  if (barred(asked)) return EXIT.refused
  if (nested() || !sampled) return through(asked)
  const mine = await place(asked)
  if (!mine) return EXIT.refused
  try {
    return await supervised(asked, mine)
  } finally {
    mine.release()
  }
}

/* What a line typed with the guard runs: verify, land and the light scripts go as they are. Not for a script that guards itself, which would then start itself without end. */
export async function asTyped(asked: Guarded): Promise<number> {
  if (!stepsAside(asked.command)) return guard(asked)
  return barred(asked) ? EXIT.refused : through(asked)
}
