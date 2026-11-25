import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { trimEventText, trimRecording, type Recording } from '../src/bench/civMockData'

/* Writes the trimmed civ-mock inputs (LB-9 C2m) into public/civmock: `bun scripts/civMockTrim.ts <C2 data dir> <C2 events dir> [out dir]`. Same file names and shapes as the C2 files, so the raw ones can be dropped in instead. */

const [dataDir, eventDir, outDir = 'public/civmock'] = process.argv.slice(2)
if (dataDir === undefined || eventDir === undefined) {
  throw new Error('usage: bun scripts/civMockTrim.ts <dir with civ-seedN.json> <dir with civ-events-seedN.jsonl> [out dir]')
}
mkdirSync(outDir, { recursive: true })
for (const seed of [1, 2, 3]) {
  const recording = JSON.parse(readFileSync(`${dataDir}/civ-seed${seed}.json`, 'utf8')) as Recording
  const trimmed = JSON.stringify(trimRecording(recording))
  const events = trimEventText(readFileSync(`${eventDir}/civ-events-seed${seed}.jsonl`, 'utf8'))
  writeFileSync(`${outDir}/civ-seed${seed}.json`, trimmed)
  writeFileSync(`${outDir}/civ-events-seed${seed}.jsonl`, events)
  console.log(`seed ${seed}: recording ${(trimmed.length / 1024).toFixed(0)} KB, events ${(events.length / 1024).toFixed(0)} KB`)
}
