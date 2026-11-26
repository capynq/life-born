import type { Region } from '../../engine/region'
import type { SlotMode } from '../../systems/habitability'
import type { LifeCause, LifeSlot } from '../../systems/life'
import { Flag, Kind } from '../../sim/bodies'
import { active } from '../planetSystems/record'
import { SYSTEM_COMPONENT, type SystemRecord } from '../planetSystems/types'
import { lifeStampOf } from './stamp'

export const LIFE_COLUMNS = 4
const MODE_SHIFT = 3
const RUNG_SHIFT = 5
const CAUSE_SHIFT = 8
const WORLD_SHIFT = 11
const SLOT_BITS = 3
const SLOT_MASK = 7
const MODE_MASK = 3
const RUNG_MASK = 7
const CAUSE_MASK = 7
const WORLD_MASK = 31
const OFFSET_DRIFT = 1e-6
const MAX_STALE_STEPS = 30

export interface LifeRow {
  hostId: number
  slot: number
  mode: SlotMode
  rung: number
  cause: LifeCause
  since: number
  endedAt: number
}

interface Cache {
  rows: Float64Array
  stamp: number
  offset: number
  steps: number
}

const caches = new WeakMap<Region, Cache>()

function rowsOf(region: Region, offset: number): Float64Array {
  const { bodies } = region
  const { kind, id: ids, flags } = bodies
  const records = region.component<SystemRecord>(SYSTEM_COMPONENT)
  const hosts: { id: number; life: readonly LifeSlot[] }[] = []
  let count = 0
  for (let i = 0; i < bodies.count; i++) {
    const rogue = kind[i] === Kind.Planet && (flags[i] & Flag.Rogue) !== 0
    if (kind[i] !== Kind.Star && kind[i] !== Kind.WhiteDwarf && !rogue) {
      continue
    }
    const record = records.get(ids[i])
    const moons = rogue ? undefined : record?.moonLife
    const life = moons === undefined || moons.length === 0 ? record?.life : [...(record?.life ?? []), ...moons]
    if (life !== undefined && life.length > 0) {
      hosts.push({ id: ids[i], life })
      count += life.length
    }
  }
  hosts.sort((a, b) => a.id - b.id)
  const out = new Float64Array(count * LIFE_COLUMNS)
  let at = 0
  for (const host of hosts) {
    for (const entry of host.life) {
      out[at] = host.id
      out[at + 1] = (entry.slot & SLOT_MASK) | (entry.mode << MODE_SHIFT) | (entry.rung << RUNG_SHIFT) | (entry.cause << CAUSE_SHIFT) | ((entry.slot >> SLOT_BITS) << WORLD_SHIFT)
      out[at + 2] = entry.since - offset
      out[at + 3] = entry.endedAt < 0 ? -1 : entry.endedAt - offset
      at += LIFE_COLUMNS
    }
  }
  return out
}

/* One row per life entry of a host, sorted by host id then slot, LIFE_COLUMNS numbers each: the host's body id (a rogue's own id for a rogue's entry), a code ((slot & 7) | mode << 3 | rung << 5 | cause << 8 | (slot >> 3) << 11, so a planet's code is the same as before moons and the life slot of a moon or a rogue comes back whole), the time the current (or last) spell began and the time the last one ended, both in epoch seconds (-1 for never). The page reads the sim's answer from this table and decodes it with lifeRowsOf. A frame is posted every few steps and the entry lists change rarely, so the rows are rebuilt only when a row changed (touchLife) or MAX_STALE_STEPS steps (one game-second) have passed, which bounds how long a host that left keeps its rows; the rows go out as a copy, since the page takes the buffer. */
export function lifeFrame(region: Region): Float64Array {
  if (!active(region)) {
    return new Float64Array(0)
  }
  const stamp = lifeStampOf(region)
  const offset = region.time - region.epochTime()
  const cache = caches.get(region)
  if (cache !== undefined && cache.stamp === stamp && Math.abs(cache.offset - offset) < OFFSET_DRIFT && region.steps >= cache.steps && region.steps - cache.steps < MAX_STALE_STEPS) {
    return cache.rows.slice()
  }
  const rows = rowsOf(region, offset)
  caches.set(region, { rows, stamp, offset, steps: region.steps })
  return rows.slice()
}

export function lifeRowsOf(rows: ArrayLike<number> | undefined): LifeRow[] {
  if (rows === undefined) {
    return []
  }
  const out: LifeRow[] = []
  for (let k = 0; k + LIFE_COLUMNS <= rows.length; k += LIFE_COLUMNS) {
    const code = rows[k + 1]
    out.push({
      hostId: rows[k],
      slot: (code & SLOT_MASK) | (((code >> WORLD_SHIFT) & WORLD_MASK) << SLOT_BITS),
      mode: ((code >> MODE_SHIFT) & MODE_MASK) as SlotMode,
      rung: (code >> RUNG_SHIFT) & RUNG_MASK,
      cause: ((code >> CAUSE_SHIFT) & CAUSE_MASK) as LifeCause,
      since: rows[k + 2],
      endedAt: rows[k + 3],
    })
  }
  return out
}
