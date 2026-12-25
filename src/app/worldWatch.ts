import { WORLD_ROW_COLUMNS, WORLD_ROW_NAMES } from '../features/worlds/frame'
import type { WorldDetail, WorldTablesStore } from '../worker/worldTables'

/* The one sender of `watchWorld` (LB-124 W4): the worker keeps the watched world current and sends its detail, so the page names one world at a time. Precedence: a probe's pin (dev hooks), then the home world of the civilisation watch mode follows, then the selected home world (the card's and the close-up's subject), then the home world of the civilisation the clock's hold looks at (its home star is selected: without this its row would not move at a slow clock, and a war there would not be seen), else none. It sends only on a change. Detail is trusted only while it is the target's: a new target drops the old detail until its own lands. */
export type WorldRow = Record<(typeof WORLD_ROW_NAMES)[number], number>

export interface WorldPlace {
  sysId: number
  slot: number
}

export interface WorldWatchSource {
  readonly worlds: WorldTablesStore
  watchWorld(world: WorldPlace | null): void
}

const placeKey = (p: WorldPlace | null): string => (p === null ? '' : `${p.sysId}:${p.slot}`)

export class WorldWatch {
  private sent: string | null = null
  private pinned: WorldPlace | null | undefined = undefined
  private rowsStamp = -1
  private parsed: WorldRow[] = []
  private target: WorldPlace | null = null

  constructor(private readonly source: WorldWatchSource) {}

  /* A probe's own target (dev hooks): it wins until cleared with `undefined`. */
  pin(world: WorldPlace | null | undefined): void {
    this.pinned = world
  }

  get rows(): readonly WorldRow[] {
    const store = this.source.worlds
    if (store.rowsStamp !== this.rowsStamp || this.parsed.length * WORLD_ROW_COLUMNS !== store.rows.length) {
      this.rowsStamp = store.rowsStamp
      const out: WorldRow[] = []
      for (let o = 0; o + WORLD_ROW_COLUMNS <= store.rows.length; o += WORLD_ROW_COLUMNS) {
        const row = {} as WorldRow
        WORLD_ROW_NAMES.forEach((name, k) => (row[name] = store.rows[o + k]))
        out.push(row)
      }
      this.parsed = out
    }
    return this.parsed
  }

  /* The record of a world as the worker picks it (features/worlds/watch.ts): its living civ's, else the last ended one. */
  rowOf(sysId: number, slot: number): WorldRow | null {
    let best: WorldRow | null = null
    for (const row of this.rows) {
      if (row.sysId === sysId && row.slot === slot && (best === null || best.ended >= 0)) {
        best = row
      }
    }
    return best
  }

  /* The world a civ rose on, by its living record, else its latest (a people back on the world it lost has two). */
  homeOfCiv(civ: number): WorldPlace | null {
    const own = civ < 0 ? [] : this.rows.filter((r) => r.civ === civ)
    const row = own.find((r) => r.ended < 0) ?? own.at(-1)
    return row === undefined ? null : { sysId: row.sysId, slot: row.slot }
  }

  /* How many ruins the latest record of the civ's home world holds, or -1 without one. */
  ruinsOf(civ: number): number {
    return this.rows.filter((r) => r.civ === civ).at(-1)?.ruins ?? -1
  }

  /* True while the living record of the civ's home world has a war on. */
  atWar(civ: number): boolean {
    return civ >= 0 && this.rows.some((r) => r.civ === civ && r.ended < 0 && r.wars > 0)
  }

  /* Each tick: the civ watch mode follows (-1 for none), the selected planet (null for none) and the civ the clock's hold looks at (-1 for none). */
  sync(watchedCiv: number, selected: WorldPlace | null, lookedCiv = -1): WorldPlace | null {
    const home = selected !== null && this.rowOf(selected.sysId, selected.slot) !== null ? selected : null
    const want = this.pinned !== undefined ? this.pinned : (this.homeOfCiv(watchedCiv) ?? home ?? this.homeOfCiv(lookedCiv))
    const key = placeKey(want)
    if (key !== this.sent) {
      this.sent = key
      this.source.watchWorld(want === null ? null : { sysId: want.sysId, slot: want.slot })
    }
    this.target = want
    return want
  }

  get watched(): WorldPlace | null {
    return this.target
  }

  /* The detail of a world, only while it is the watched one and the detail is its own people's. The frame names the detail by civ, not by record: two records of one civ stand on the same world, and the worker sends the new record's row and its detail in the same frame, so the detail is always the head record's. */
  detailOf(sysId: number, slot: number): WorldDetail | null {
    const t = this.target
    const detail = this.source.worlds.detail
    if (t === null || detail === null || t.sysId !== sysId || t.slot !== slot) {
      return null
    }
    const row = this.rowOf(sysId, slot)
    return row !== null && row.civ === detail.civ ? detail : null
  }

  get detailStamp(): number {
    return this.source.worlds.detailStamp
  }
}
