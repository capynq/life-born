import { closeSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { startedAt } from '../verify/jobs'
import { BUDGET_GB, DIR_ENV, DISK_START_GB, GIB, GUARD_DIR, LOCK_WAIT_MS, MOST_RUNS, MOST_USER_PROCS, SPARE_GB, diskOn, gbText, goneText } from './guard.constants'
import type { Readings } from './machine'
import { tryLock } from './native'

/* The one budget of the machine: a file a run, read and written under one lock. A booking whose guard and command are both gone is void. */

export interface Wanted {
  gb: number
  command: string[]
  folder: string
}

export interface Booking extends Wanted {
  pid: number
  began: string
  child?: number
  childBegan?: string
}

export interface Place {
  /* The command's process, which holds the booking should the guard be killed. */
  adopt: (child: number) => void
  release: () => void
}

export const guardDir = (): string => process.env[DIR_ENV] || join(homedir(), GUARD_DIR)

const shown = (b: Booking): string => `${b.gb} GB \`${b.command.map((word) => word.replace(/^.*\/(?=[^/\s]+$)/, '')).join(' ').slice(0, 80)}\` (pid ${b.pid}, in ${b.folder})`

/* What the machine itself is short of for this run, or null. */
function short(want: Wanted, readings: Readings): string | null {
  if (readings.gone !== undefined) return goneText(readings.gone)
  if (readings.processes > MOST_USER_PROCS) return `${readings.processes} processes are running for this user, over ${MOST_USER_PROCS}`
  if (readings.availableBytes < (want.gb + SPARE_GB) * GIB) return `${gbText(readings.availableBytes)} of memory is available, under the ${want.gb + SPARE_GB} GB it needs`
  return readings.diskBytes < DISK_START_GB * GIB ? `${diskOn(readings.diskBytes, readings.diskOf)}, under ${DISK_START_GB} GB` : null
}

/* What the runs already booked leave no room for, or null. */
function crowded(want: Wanted, running: Booking[]): string | null {
  if (want.gb > BUDGET_GB) return `it asks ${want.gb} GB and the budget is ${BUDGET_GB} GB`
  if (running.some((b) => b.folder === want.folder && JSON.stringify(b.command) === JSON.stringify(want.command))) return 'this command is already running in this folder'
  if (running.length >= MOST_RUNS) return `${MOST_RUNS} runs are going already`
  const booked = running.reduce((sum, b) => sum + b.gb, 0)
  return booked + want.gb > BUDGET_GB ? `${booked} GB of ${BUDGET_GB} GB is booked and it asks ${want.gb} GB` : null
}

/* Why a run may not start beside those booked, or null. */
export function refusal(want: Wanted, running: Booking[], readings: Readings): string | null {
  const why = crowded(want, running) ?? short(want, readings)
  return why === null ? null : `${why}; running: ${running.length === 0 ? 'nothing under the guard' : running.map(shown).join(', ')}`
}

function lives(pid: number, began: string): boolean {
  try {
    process.kill(pid, 0)
  } catch {
    return false
  }
  const now = startedAt(pid)
  return now === '' || began === '' || now === began
}

/* The live bookings; a void or unreadable one is removed. */
export function bookings(dir: string): Booking[] {
  const runs = join(dir, 'runs')
  mkdirSync(runs, { recursive: true })
  const out: Booking[] = []
  for (const name of readdirSync(runs).filter((n) => n.endsWith('.json'))) {
    let booking: Booking | null = null
    try {
      booking = JSON.parse(readFileSync(join(runs, name), 'utf8')) as Booking
    } catch {
      /* Removed below, or by its own run just now. */
    }
    if (booking && (lives(booking.pid, booking.began) || (booking.child !== undefined && lives(booking.child, booking.childBegan ?? '')))) out.push(booking)
    else rmSync(join(runs, name), { force: true })
  }
  return out
}

/* Written aside and moved into place, so that no reader sees half of it. */
function write(dir: string, booking: Booking): void {
  const file = join(dir, 'runs', `${booking.pid}.json`)
  writeFileSync(`${file}.new`, JSON.stringify(booking))
  renameSync(`${file}.new`, file)
}

async function locked<T>(dir: string, step: () => T): Promise<T> {
  mkdirSync(dir, { recursive: true })
  const fd = openSync(join(dir, 'lock'), 'a')
  try {
    const until = Date.now() + LOCK_WAIT_MS
    while (!tryLock(fd)) {
      if (Date.now() > until) throw new Error(`guard: ${join(dir, 'lock')} is held for too long`)
      await Bun.sleep(20)
    }
    return step()
  } finally {
    closeSync(fd)
  }
}

export async function book(want: Wanted, readings: (folder: string) => Readings, dir = guardDir()): Promise<Place | { refused: string }> {
  return locked(dir, () => {
    const why = refusal(want, bookings(dir), readings(want.folder))
    if (why !== null) return { refused: why }
    const mine: Booking = { ...want, pid: process.pid, began: startedAt(process.pid) }
    write(dir, mine)
    return {
      adopt: (child: number) => write(dir, { ...mine, child, childBegan: startedAt(child) }),
      release: () => rmSync(join(dir, 'runs', `${mine.pid}.json`), { force: true }),
    }
  })
}
