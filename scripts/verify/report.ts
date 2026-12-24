import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { Failure } from './bunTest'

/* What a run of verify leaves for the run that started it. */

export interface Report {
  /* The parts that failed: check, tests, long, timing, build. */
  failed: string[]
  failures: Pick<Failure, 'file' | 'name'>[]
}

export function writeReport(file: string, report: Report): void {
  writeFileSync(file, JSON.stringify({ failed: report.failed, failures: report.failures.map(({ file, name }) => ({ file, name })) }))
}

/* Null when the run died before it could say. */
export function readReport(file: string): Report | null {
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Report) : null
}
