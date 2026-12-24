import { WORLD_ROW_UNDER } from '../features/worlds/frame'
import { SIDE, WRECKS } from '../render/guard/guard.constants'
import { frontFoes, frontOwn, homeWarShips, seatShips } from '../render/guard/guardRule'
import { LIGHT_FLAG, STAGE } from '../systems/civ/config'
import { PATTERN } from '../systems/civ/patterns'
import type { CivBook, CivInfo } from './civBook'
import type { WorldRow } from './worldWatch'

/* The worlds with a war round them now (LB-143, step 7), and the ships of each side there. */

export interface Post {
  sys: number
  slot: number
  civ: number
  side: number
  foe: boolean
  ships: number
  /* The wrecks its side leaves here when the war is over. */
  wrecks: number
}

export type PostBook = Pick<CivBook, 'civs' | 'count' | 'sys' | 'civ' | 'colony' | 'flags' | 'linkOf' | 'isMark' | 'sysOfHost'>
export type WarRow = Pick<WorldRow, 'civ' | 'sysId' | 'slot' | 'stage' | 'wars' | 'bits' | 'ended'>

const LINKS = 4

const sideOfRow = (book: PostBook, row: number): number => ((book.flags[row] & LIGHT_FLAG.faction) !== 0 ? SIDE.risen : SIDE.own)

/* A people split in two: its seat keeps a guard, and at each settled star joined to one of the other side the two stand against each other. */
function civilPosts(book: PostBook, info: CivInfo, out: Post[]): void {
  const rows = new Map<number, number>()
  for (let r = 0; r < book.count; r++) {
    if (book.civ[r] === info.id && !book.isMark(r)) {
      rows.set(book.sys[r], r)
    }
  }
  const seat = book.sysOfHost(info.seatHost)
  if (seat >= 0 && info.seatSlot >= 0) {
    out.push({ sys: seat, slot: info.seatSlot, civ: info.id, side: SIDE.own, foe: false, ships: seatShips(info.lights), wrecks: WRECKS.seat })
  }
  for (const [sys, row] of rows) {
    const side = sideOfRow(book, row)
    let crossings = 0
    for (let k = 0; k < LINKS; k++) {
      const other = rows.get(book.linkOf(row, k))
      crossings += other !== undefined && sideOfRow(book, other) !== side ? 1 : 0
    }
    const slot = sys === seat ? info.seatSlot : book.colony[row]
    if (crossings === 0 || slot < 0) {
      continue
    }
    if (sys !== seat) {
      out.push({ sys, slot, civ: info.id, side, foe: false, ships: frontOwn(crossings), wrecks: WRECKS.front })
    }
    out.push({ sys, slot, civ: info.id, side: side === SIDE.own ? SIDE.risen : SIDE.own, foe: true, ships: frontFoes(crossings), wrecks: WRECKS.front })
  }
}

/* A home world at war in its space age has ships of both sides over it; one under the ice has none. */
function homePost(row: WarRow, out: Post[]): void {
  const ships = homeWarShips(row.wars)
  if (ships === 0 || row.ended >= 0 || row.stage !== STAGE.spacefaring || (row.bits & WORLD_ROW_UNDER) !== 0) {
    return
  }
  const at = { sys: row.sysId, slot: row.slot, civ: row.civ, ships, wrecks: WRECKS.home }
  out.push({ ...at, side: SIDE.own, foe: false }, { ...at, side: SIDE.risen, foe: true })
}

export function postsNow(book: PostBook, worlds: readonly WarRow[]): Post[] {
  const out: Post[] = []
  for (const info of book.civs.values()) {
    if (info.pattern === PATTERN.civilWar) {
      civilPosts(book, info, out)
    }
  }
  for (const row of worlds) {
    homePost(row, out)
  }
  return out
}
