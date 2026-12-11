import type { WorldRow } from './worldWatch'

/* One people of a world, as the chain reads it (LB-132 slice B): each world row names the civ of the earlier record on the same world in its `prev` column (-1 for the first people), so the page walks a world's peoples back from the living or the latest record. Pure: names and founding years come from the callers. `founded` is the year its minds rose (NaN when the page has none), `ended` the year it ended (-1 while it lives), `compact` that the record was cut down to its log and pictures, `away` that it ended while its civ lives on elsewhere. */
export interface ChainLink {
  civ: number
  name: string
  founded: number
  ended: number
  live: boolean
  compact: boolean
  /* The record ended but its people live on elsewhere (the seat moved away: the world was lost, not the people). */
  away: boolean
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

/* The record that stands for a world: its living people's, else the latest that ended there (the one nothing points at; a later ending, then a higher civ id, breaks a tie). */
export function headRowOf(rows: readonly WorldRow[], sysId: number, slot: number): WorldRow | null {
  const here = rows.filter((r) => r.sysId === sysId && r.slot === slot)
  const live = here.filter((r) => r.ended < 0)
  if (live.length > 0) {
    return live.reduce((a, b) => (b.civ > a.civ ? b : a))
  }
  const pointed = new Set(here.map((r) => r.prev))
  const heads = here.filter((r) => !pointed.has(r.civ))
  const pool = heads.length > 0 ? heads : here
  return pool.length === 0 ? null : pool.reduce((a, b) => (b.ended > a.ended || (b.ended === a.ended && b.civ > a.civ) ? b : a))
}

function linkOf(row: WorldRow, names: ChainNames): ChainLink {
  const born = names.born(row.civ)
  return { civ: row.civ, name: names.name(row.civ), founded: Number.isFinite(born) ? born : Number.NaN, ended: row.ended, live: row.ended < 0, compact: isCompact(row), away: row.ended >= 0 && names.lives?.(row.civ) === true, sysId: row.sysId, slot: row.slot, stamp: `${row.year}|${row.nextTick < 0 ? 1 : 0}|${row.bits & COMPACT_BIT}` }
}

/* The records from `start` back to the first people, newest first, never revisiting a record and stopping at a `prev` the table no longer holds or one on another world. */
function walkBack(rows: readonly WorldRow[], start: WorldRow): WorldRow[] {
  const byCiv = new Map(rows.map((r) => [r.civ, r]))
  const seen = new Set<number>()
  const out: WorldRow[] = []
  for (let row: WorldRow | undefined = start; row !== undefined && !seen.has(row.civ); row = byCiv.get(row.prev)) {
    if (row.sysId !== start.sysId || row.slot !== start.slot) {
      break
    }
    seen.add(row.civ)
    out.push(row)
  }
  return out
}

/* A world's peoples, oldest first, from its head record. Empty when the world has no record. */
export function chainOf(rows: readonly WorldRow[], sysId: number, slot: number, names: ChainNames): ChainLink[] {
  const head = headRowOf(rows, sysId, slot)
  return head === null ? [] : walkBack(rows, head).reverse().map((r) => linkOf(r, names))
}

/* The peoples before `civ` on its world, oldest first (none for a first people or a civ with no record). */
export function chainBefore(rows: readonly WorldRow[], civ: number, names: ChainNames): ChainLink[] {
  const row = rows.find((r) => r.civ === civ)
  return row === undefined ? [] : walkBack(rows, row).slice(1).reverse().map((r) => linkOf(r, names))
}
