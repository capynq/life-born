import { describe, expect, test } from 'bun:test'
import { gunzipSync } from 'node:zlib'
import { deserialize } from 'node:v8'
import { readFileSync } from 'node:fs'
import { SYSTEM_COMPONENT, type SystemRecord } from '../src/features/planetSystems'
import { isOlderUniverse } from '../src/save/migrate'
import type { SaveRecord } from '../src/save/format'
import { foldBins, hazardRow } from '../src/systems/bombardment'
import { openSimHost } from '../src/worker/simHost'

const FIXTURES = ['save-f4c5694.v8.gz', 'save-0d09c47.v8.gz']
const TIMEOUT = 300_000

describe('the impact schedule on the old-save fixtures', () => {
  test.each(FIXTURES)('%s loads, steps, and each record sits where a pure replay from its first bin puts it', (name) => {
    const record = deserialize(gunzipSync(readFileSync(new URL(`./fixtures/${name}`, import.meta.url).pathname))) as SaveRecord
    const opened = openSimHost({ seed: record.seed, threads: 0, resume: { snapshot: record.snapshot, host: record.host, tolerant: isOlderUniverse(record) } })
    expect(opened.ok).toBe(true)
    if (!opened.ok) {
      return
    }
    const region = opened.host.region
    const records = region.component<SystemRecord>(SYSTEM_COMPONENT)
    const first = new Map<number, number>()
    for (let i = 0; i < 1200; i++) {
      region.step()
      for (const [id, entry] of records.entries()) {
        if (entry.bin !== undefined && !first.has(id)) {
          first.set(id, entry.bin)
        }
      }
    }
    let compared = 0
    for (const [id, entry] of records.entries()) {
      const start = first.get(id)
      if (start === undefined || entry.bin === undefined) {
        continue
      }
      const replay = { bin: start, traits: 0 }
      foldBins(hazardRow(record.seed, entry.sysId), entry.bornAt ?? -Infinity, replay, entry.bin, Infinity, entry.showerBin ?? -1, entry.never ?? 0, null, null)
      expect(replay.bin).toBe(entry.bin)
      expect(entry.traits ?? 0).toBe(replay.traits)
      compared++
    }
    expect(compared).toBeGreaterThan(0)
  }, TIMEOUT)
})
