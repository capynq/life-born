import { medianOf, type Durations } from './shards'

/* How long each part of verify may take before it is killed, in seconds. Generous: a busy machine at nice 19 is several times slower than the recorded run. */

export const CHECK_LIMIT = 600
export const BUILD_LIMIT = 900
export const LONG_LIMIT = 1500
const FLOOR = 300
const TIMES_RECORDED = 6

export function testLimit(files: string[], durations: Durations): number {
  const median = medianOf(files, durations)
  const recorded = files.reduce((sum, file) => sum + (durations[file] ?? median), 0)
  return Math.max(FLOOR, Math.round(recorded * TIMES_RECORDED))
}
