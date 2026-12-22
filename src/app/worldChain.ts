import type { WorldRow } from './worldWatch'

/* One record of a world, as the chain reads it (LB-132 slice B, LB-133): each world row names the record before it on the same world in its `prev` column (a record id, -1 for the first), so the page walks a world's records back from the living or the latest one. A record's own id is `rec`: its civ id, except for the fresh record a people gets on the birth world it lost and took back, so one civ can stand twice in a chain. Pure: names and founding years come from the callers. `founded` is the year its minds rose (NaN when the page has none), `ended` the year it ended (-1 while it lives), `compact` that the record was cut down to its log and pictures, `away` that it ended while its civ lives on elsewhere, `returned` that it ended when its people lost this world and a later record of theirs stands on it (they came back). */
export interface ChainLink {
  rec: number
  civ: number
  name: string
  founded: number
  ended: number
  live: boolean
  compact: boolean
  /* The record ended but its people live on elsewhere (the seat moved away: the world was lost, not the people). */
  away: boolean
  /* The record ended when its people lost the world, and a later record of the same people stands on it. */
  returned: boolean
  sysId: number
  slot: number
  /* Moves when the record's own tick or cut-down state does: an answer asked before it may lack the end, so it is asked again. */
  stamp: string
}

export interface ChainNames {
  name(civ: number): string
  born(civ: number): number
  /* Whether the civ still lives among the stars (the page's civ rows); absent reads as no. */
  lives?(civ: number): boolean
}

export const COMPACT_BIT = 16

export const isCompact = (row: Pick<WorldRow, 'bits'>): boolean => (row.bits & COMPACT_BIT) !== 0

/* The record that stands for a world: its living record, else the latest that ended there (the one nothing points at; a later ending, then a higher record id, breaks a tie). */
export function headRowOf(rows: readonly WorldRow[], sysId: number, slot: number): WorldRow | null {
  const here = rows.filter((r) => r.sysId === sysId && r.slot === slot)
  const live = here.filter((r) => r.ended < 0)
  if (live.length > 0) {
    return live.reduce((a, b) => (b.rec > a.rec ? b : a))
  }
  const pointed = new Set(here.map((r) => r.prev))
  const heads = here.filter((r) => !pointed.has(r.rec))
  const pool = heads.length > 0 ? heads : here
  return pool.length === 0 ? null : pool.reduce((a, b) => (b.ended > a.ended || (b.ended === a.ended && b.rec > a.rec) ? b : a))
}

/* Whether a later record of the same civ stands on the same world (the people came back to the world this record ended on). */
function laterOfCiv(rows: readonly WorldRow[], row: WorldRow): boolean {
  return rows.some((r) => r !== row && r.civ === row.civ && r.sysId === row.sysId && r.slot === row.slot && r.rec > row.rec)
}

function linkOf(rows: readonly WorldRow[], row: WorldRow, names: ChainNames): ChainLink {
  const born = names.born(row.civ)
  const returned = row.ended >= 0 && laterOfCiv(rows, row)
  return { rec: row.rec, civ: row.civ, name: names.name(row.civ), founded: Number.isFinite(born) ? born : Number.NaN, ended: row.ended, live: row.ended < 0, compact: isCompact(row), away: row.ended >= 0 && !returned && names.lives?.(row.civ) === true, returned, sysId: row.sysId, slot: row.slot, stamp: `${row.year}|${row.nextTick < 0 ? 1 : 0}|${row.bits & COMPACT_BIT}` }
}

/* The records from `start` back to the first, newest first, never revisiting a record and stopping at a `prev` the table no longer holds or one on another world. */
function walkBack(rows: readonly WorldRow[], start: WorldRow): WorldRow[] {
  const byRec = new Map(rows.map((r) => [r.rec, r]))
  const seen = new Set<number>()
  const out: WorldRow[] = []
  for (let row: WorldRow | undefined = start; row !== undefined && !seen.has(row.rec); row = byRec.get(row.prev)) {
    if (row.sysId !== start.sysId || row.slot !== start.slot) {
      break
    }
    seen.add(row.rec)
    out.push(row)
  }
  return out
}

/* A world's records, oldest first, from its head record. Empty when the world has no record. */
export function chainOf(rows: readonly WorldRow[], sysId: number, slot: number, names: ChainNames): ChainLink[] {
  const head = headRowOf(rows, sysId, slot)
  return head === null ? [] : walkBack(rows, head).reverse().map((r) => linkOf(rows, r, names))
}

/* The rows of the records before record `rec` on its world, newest first (none for a first record or an id with no record). */
export function recordsBefore(rows: readonly WorldRow[], rec: number): WorldRow[] {
  const row = rows.find((r) => r.rec === rec)
  return row === undefined ? [] : walkBack(rows, row).slice(1)
}

/* The same as chain links, oldest first. */
export function chainBefore(rows: readonly WorldRow[], rec: number, names: ChainNames): ChainLink[] {
  return recordsBefore(rows, rec).reverse().map((r) => linkOf(rows, r, names))
}
