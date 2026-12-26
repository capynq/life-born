import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/* Test files split into equal shares by how long each took when last recorded. */

export type Durations = Record<string, number>

export const DURATIONS_FILE = 'scripts/verify/durations.json'

/* A number a test file, kept as JSON: its seconds here, its memory in limits.ts. */
export function loadDurations(root: string, kept = DURATIONS_FILE): Durations {
  const file = join(root, kept)
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Durations) : {}
}

export function saveDurations(root: string, durations: Durations, kept = DURATIONS_FILE, places = 1): void {
  const scale = 10 ** places
  const lines = Object.keys(durations)
    .filter((file) => existsSync(join(root, file)))
    .sort()
    .map((file) => `  ${JSON.stringify(file)}: ${Math.round(durations[file] * scale) / scale}`)
  writeFileSync(join(root, kept), `{\n${lines.join(',\n')}\n}\n`)
}

export function medianOf(files: string[], durations: Durations): number {
  const known = files.flatMap((f) => (f in durations ? [durations[f]] : [])).sort((a, b) => a - b)
  return known[known.length >> 1] ?? 1
}

/* Longest first into the lightest share. A file with no record counts as the median one. */
export function split(files: string[], durations: Durations, shares: number): string[][] {
  const median = medianOf(files, durations)
  const cost = (file: string): number => durations[file] ?? median
  const out = Array.from({ length: shares }, () => ({ total: 0, files: [] as string[] }))
  for (const file of [...files].sort((a, b) => cost(b) - cost(a) || a.localeCompare(b))) {
    const lightest = out.reduce((best, share) => (share.total < best.total ? share : best))
    lightest.files.push(file)
    lightest.total += cost(file)
  }
  return out.map((share) => share.files).filter((list) => list.length > 0)
}
