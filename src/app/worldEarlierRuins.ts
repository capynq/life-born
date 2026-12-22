import type { EarlierRuin } from '../render/worldMap'
import { SNAP } from '../systems/world/config'
import { ruinShown } from '../systems/world/ruins'
import { sizeCode, unpack, type PastWorld } from '../systems/world/snapshot'
import type { Snapshot } from '../systems/world/types'
import type { WorldSnapshots } from '../worker/worldTables'
import { isCompact, recordsBefore } from './worldChain'
import { EARLIER_MAX } from './worldEarlier'
import { RUINS_RETRY_MS } from './worldEarlierRuins.constants'
import type { WorldRow } from './worldWatch'

/* The ruins under a resettled world's head record (LB-133): a people back on the birth world it lost has a fresh record with no cities, while the towns that fell with the world stay on the records before it. The frame ships only the head's detail, so they are read from each earlier record's look-back answer: its end picture holds every town standing when the world was lost (they fell that year) and the older ruins. A picture keeps no year a ruin fell, so an older one is dated by the last picture it is not in yet: it fell then or later, and is shown only while even that year is young enough for ruinShown. A record holds at most as many ruins as its row counts (past its cap the sim drops the longest fallen, and of one year the first founded): a picture keeps no city id, so of one year the towns whose site stood empty in the latest picture are taken as the last founded, which gives most of the sim's own set, not all of it. */
export interface EarlierRuinsPort {
  snapshotsOf(rec: number): WorldSnapshots | null
  lookBack(rec: number): void
}

const NO_RUINS: readonly EarlierRuin[] = []

type PastTown = PastWorld['towns'][number]

const ruinKey = (t: PastTown): string => `${t.region}|${sizeCode(t.size)}|${t.purpose}|${t.era}`

/* Every ruin an ended record's pictures give, the newest first, of one year the last founded; null until its end picture is in the answer. */
export function ruinsOfPictures(snaps: readonly Snapshot[]): EarlierRuin[] | null {
  const end = snaps.filter((s) => s.kind === SNAP.end).at(-1)
  if (end === undefined) {
    return null
  }
  const before = snaps.filter((s) => s !== end && s.year <= end.year).map((s) => {
    const { towns } = unpack(s)
    return { year: s.year, ruins: new Set(towns.filter((t) => t.ruin).map(ruinKey)), live: new Set(towns.filter((t) => !t.ruin).map((t) => t.region)) }
  })
  const out: { ruin: EarlierRuin; emptyAt: number }[] = []
  for (const t of unpack(end).towns) {
    const fell = t.ruin ? before.filter((s) => !s.ruins.has(ruinKey(t))).at(-1)?.year : end.year
    if (fell !== undefined) {
      const emptyAt = before.filter((s) => !s.live.has(t.region)).at(-1)?.year ?? Number.NEGATIVE_INFINITY
      out.push({ ruin: { region: t.region, size: t.size, era: t.era, purpose: t.purpose, diedAt: fell }, emptyAt })
    }
  }
  const newer = (a: number, b: number): number => (a === b ? 0 : b - a)
  return out.sort((a, b) => b.ruin.diedAt - a.ruin.diedAt || newer(a.emptyAt, b.emptyAt) || b.ruin.region - a.ruin.region).map((o) => o.ruin)
}

export class EarlierRuins {
  private readonly read = new Map<number, readonly EarlierRuin[]>()
  private readonly askedAt = new Map<number, number>()
  private key = ''
  private list = NO_RUINS

  constructor(private readonly port: EarlierRuinsPort) {}

  /* Moves when the list does. */
  get stamp(): string {
    return this.key
  }

  /* The ruins to show under `head` at a civ year; the same list until it changes. Only a resettled head (its record id is not its civ id) has any. `wall` in ms paces the asks. */
  under(head: WorldRow, rows: readonly WorldRow[], civYear: number, wall: number): readonly EarlierRuin[] {
    if (head.rec === head.civ) {
      return NO_RUINS
    }
    const shown: EarlierRuin[] = []
    let key = ''
    for (const row of recordsBefore(rows, head.rec).slice(0, EARLIER_MAX)) {
      if (row.ruins === 0 || isCompact(row) || !ruinShown(row.ended, civYear)) {
        continue
      }
      const kept = (this.ruinsOf(row.rec, wall) ?? NO_RUINS).slice(0, row.ruins).filter((r) => ruinShown(r.diedAt, civYear))
      shown.push(...kept)
      key += `${row.rec}:${kept.length},`
    }
    if (key !== this.key) {
      this.key = key
      this.list = shown
    }
    return this.list
  }

  private ruinsOf(rec: number, wall: number): readonly EarlierRuin[] | null {
    const known = this.read.get(rec)
    if (known !== undefined) {
      return known
    }
    const answer = this.port.snapshotsOf(rec)
    const ruins = answer === null ? null : ruinsOfPictures(answer.snaps)
    if (ruins !== null) {
      this.read.set(rec, ruins)
    } else if (wall - (this.askedAt.get(rec) ?? Number.NEGATIVE_INFINITY) >= RUINS_RETRY_MS) {
      this.askedAt.set(rec, wall)
      this.port.lookBack(rec)
    }
    return ruins
  }
}
