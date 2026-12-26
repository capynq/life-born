import { medianOf, type Durations } from './shards'

/* How long each part of verify may take before it is killed, in seconds, and how its test processes are kept within the booked memory, in GB. The times are generous: a busy machine at nice 19 is several times slower than the recorded run. */

export const CHECK_LIMIT = 600
export const BUILD_LIMIT = 900
export const LONG_LIMIT = 1500
const FLOOR = 300
const TIMES_RECORDED = 6

/* The most one test process is given files for. */
export const PROCESS_GB = 2.5
/* Measured: 0.4 */
export const LONG_GB = 1
/* verify itself, and what tests start beside their own process. */
export const PARENT_GB = 1
/* A test file with no weight on record counts as this much. */
export const LIGHT_GB = 0.1

const NAMED = 5

/* What a run says of its own weights, so that nobody has to think of looking. */
export function heldOver(files: string[], gb: number, weights: Weights): string | null {
  const planned = Math.max(PROCESS_GB, weighs(files, weights))
  return gb > planned ? `OVER ${gb.toFixed(1)} GB held by one process, ${planned.toFixed(1)} planned: ${files.join(' ')}` : null
}

export function unrecorded(files: string[], durations: Durations): string | null {
  const none = files.filter((file) => !(file in durations))
  if (none.length === 0) return null
  const more = none.length > NAMED ? ` and ${none.length - NAMED} more` : ''
  return `NO RECORD for ${none.length} of ${files.length} test files (bun run verify -- --record): ${none.slice(0, NAMED).join(' ')}${more}`
}

export function testLimit(files: string[], durations: Durations): number {
  const median = medianOf(files, durations)
  const recorded = files.reduce((sum, file) => sum + (durations[file] ?? median), 0)
  return Math.max(FLOOR, Math.round(recorded * TIMES_RECORDED))
}

/* bun gives little back between the files of one test process, so what a process has loaded adds up. A process is therefore given files only up to a weight, and as many run at once as the booked memory has room for. */

/* The GB a file held at its most in a process of its own, written by verify --record. A file not named counts as LIGHT_GB. */
export type Weights = Record<string, number>

export const WEIGHTS_FILE = 'scripts/verify/memory.json'

const weightOf = (file: string, weights: Weights): number => Math.max(LIGHT_GB, weights[file] ?? 0)

export const weighs = (files: string[], weights: Weights): number => files.reduce((sum, file) => sum + weightOf(file, weights), 0)

/* How many test processes run beside each other: what the machine has room for in cores (`jobs`), and no more than the booked memory holds. The long goldens take one of both. */
export function shareCount(bookedGb: number, jobs: number, long: boolean): number {
  const room = Math.floor((bookedGb - PARENT_GB - (long ? LONG_GB : 0)) / PROCESS_GB)
  return Math.max(1, Math.min(jobs - (long ? 1 : 0), room))
}

/* The files of one process each, the longest process first. None weighs over PROCESS_GB, unless it is one file that does so by itself. */
export function batches(files: string[], durations: Durations, weights: Weights): string[][] {
  const median = medianOf(files, durations)
  const cost = (file: string): number => durations[file] ?? median
  const bins = Array.from({ length: Math.ceil(weighs(files, weights) / PROCESS_GB) }, () => ({ seconds: 0, gb: 0, files: [] as string[] }))
  for (const file of [...files].sort((a, b) => cost(b) - cost(a) || a.localeCompare(b))) {
    const gb = weightOf(file, weights)
    let into = bins.filter((bin) => bin.gb + gb <= PROCESS_GB).sort((a, b) => a.seconds - b.seconds)[0]
    if (!into) bins.push((into = { seconds: 0, gb: 0, files: [] }))
    into.seconds += cost(file)
    into.gb += gb
    into.files.push(file)
  }
  return bins.filter((bin) => bin.files.length > 0).sort((a, b) => b.seconds - a.seconds).map((bin) => bin.files)
}
