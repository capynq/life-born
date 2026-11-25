import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { recordCivs } from './record'
import type { CivRecording } from './types'

export interface RecordPlan {
  dir: string
  start: number
  end: number
  every: number
  refs: number[]
  threads: number
}

export function recordingPath(dir: string, seed: number): string {
  return `${dir}/civ-seed${seed}.json`
}

/* The recording of one seed: read from DIR, or recorded headless (one sim at a time) and written there first. */
export function loadRecording(seed: number, plan: RecordPlan, log: (line: string) => void): CivRecording {
  const path = recordingPath(plan.dir, seed)
  if (!existsSync(path)) {
    mkdirSync(plan.dir, { recursive: true })
    const data = recordCivs(seed, plan.start, plan.end, plan.every, plan.refs, plan.threads, log)
    writeFileSync(path, JSON.stringify(data))
    return data
  }
  return JSON.parse(readFileSync(path, 'utf8')) as CivRecording
}
