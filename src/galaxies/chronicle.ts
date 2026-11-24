import { HOLE_STATE } from '../features/smbh'
import { QUASAR_QUIET_S } from '../worker/feed'
import type { Galaxy, GalaxyEvent } from './tracker'
import type { Morphology } from './morphology'

export const SAMPLE_RING = 128
export const TIMELINE_CAP = 64
export const ARCHIVE_CAP = 64
export const RISES_CAP = 64
export const TYPE_HOLD_S = 120
export const WOBBLE_S = 600
export const CORE_COOLDOWN_S = 60
export const CORE_HOLD_S = QUASAR_QUIET_S
export const BURST_COOLDOWN_S = 300
export const BURST_WINDOW_S = 300
export const BURST_FACTOR = 3
export const BURST_MIN_RISE = 6
export const BURST_FLOOR = 1

export interface ChronicleRow {
  uid: number
  name: string
  stars: number
  born: number
  mass: number
  type: Morphology
  hole: number
  holeState: number
}

export interface ChronicleWind {
  hole: number
  time: number
}

export interface ChronicleSample {
  t: number
  stars: number
  mass: number
  type: Morphology
  holeState: number
}

export type ChronicleEntry =
  | { kind: 'born'; time: number; uid: number; name: string; type: Morphology }
  | { kind: 'type'; time: number; uid: number; name: string; from: Morphology; to: Morphology }
  | { kind: 'merge'; time: number; uid: number; name: string; absorbed: string; absorbedUid: number | undefined }
  | { kind: 'core'; time: number; uid: number; name: string; awake: boolean }
  | { kind: 'burst'; time: number; uid: number; name: string; births: number }

type Cooldown = 'core' | 'burst'

interface Pending {
  to: Morphology
  since: number
}

interface Chronicled {
  uid: number
  name: string
  type: Morphology
  stars: number
  samples: ChronicleSample[]
  timeline: ChronicleEntry[]
  rises: [number, number][]
  typeSince: number
  prevType: Morphology | null
  prevSince: number
  typeLeftAt: number | null
  pending: Pending | null
  awake: boolean
  windAt: number | null
  lastAt: Partial<Record<Cooldown, number>>
}

export interface ChronicleView {
  uid: number
  name: string
  type: Morphology
  typeSince: number
  archived: boolean
  samples: readonly ChronicleSample[]
  timeline: readonly ChronicleEntry[]
}

export interface GalaxyChronicleState {
  live: Chronicled[]
  archive: Chronicled[]
  lastTime: number | null
}

export interface HoleOf {
  hole: number
  state: number
}

export function chronicleRows(galaxies: readonly Galaxy[], holeOf: (uid: number) => HoleOf | undefined): ChronicleRow[] {
  return galaxies.map((g) => {
    const hole = holeOf(g.uid)
    return {
      uid: g.uid,
      name: g.name,
      stars: g.stars,
      born: g.young ?? 0,
      mass: g.stellarMass,
      type: g.morph,
      hole: hole?.hole ?? -1,
      holeState: hole?.state ?? HOLE_STATE.none,
    }
  })
}

function halve(list: ChronicleSample[]): ChronicleSample[] {
  const kept = list.filter((_, i) => i % 2 === 0)
  if (list.length % 2 === 0) {
    kept.push(list[list.length - 1])
  }
  return kept
}

function cooled(rec: Chronicled, key: Cooldown, time: number, span: number): boolean {
  const last = rec.lastAt[key]
  return last === undefined || time - last >= span
}

function clone(rec: Chronicled): Chronicled {
  return {
    ...rec,
    samples: rec.samples.map((s) => ({ ...s })),
    timeline: rec.timeline.map((e) => ({ ...e })),
    rises: rec.rises.map((r): [number, number] => [r[0], r[1]]),
    pending: rec.pending === null ? null : { ...rec.pending },
    lastAt: { ...rec.lastAt },
  }
}

function viewOf(rec: Chronicled, archived: boolean): ChronicleView {
  return { uid: rec.uid, name: rec.name, type: rec.type, typeSince: rec.typeSince, archived, samples: rec.samples, timeline: rec.timeline }
}

export class GalaxyChronicle {
  private live = new Map<number, Chronicled>()
  private archive = new Map<number, Chronicled>()
  private lastTime = Number.NEGATIVE_INFINITY

  get size(): number {
    return this.live.size + this.archive.size
  }

  view(uid: number): ChronicleView | undefined {
    const live = this.live.get(uid)
    if (live !== undefined) {
      return viewOf(live, false)
    }
    const gone = this.archive.get(uid)
    return gone === undefined ? undefined : viewOf(gone, true)
  }

  observe(time: number, rows: readonly ChronicleRow[], events: readonly GalaxyEvent[] = [], winds: readonly ChronicleWind[] = []): ChronicleEntry[] {
    if (time < this.lastTime) {
      this.live.clear()
      this.archive.clear()
    }
    this.lastTime = time
    this.followNames(rows)
    const out: ChronicleEntry[] = []
    const byName = new Map<string, Chronicled>()
    for (const rec of this.live.values()) {
      byName.set(rec.name, rec)
    }
    for (const e of events) {
      if (e.type !== 'merged') {
        continue
      }
      const heir = byName.get(e.into)
      const gone = byName.get(e.absorbed) ?? this.archivedNamed(e.absorbed)
      if (heir !== undefined) {
        this.log(heir, { kind: 'merge', time, uid: heir.uid, name: heir.name, absorbed: e.absorbed, absorbedUid: gone?.uid }, out)
      }
    }
    const windOf = new Map<number, number>()
    for (const w of winds) {
      windOf.set(w.hole, Math.max(windOf.get(w.hole) ?? Number.NEGATIVE_INFINITY, w.time))
    }
    const seen = new Set<number>()
    for (const row of rows) {
      seen.add(row.uid)
      let rec = this.live.get(row.uid)
      const fresh = rec === undefined
      if (rec === undefined) {
        rec = this.newRecord(row, time)
        this.live.set(row.uid, rec)
        this.log(rec, { kind: 'born', time, uid: row.uid, name: row.name, type: row.type }, out)
      }
      this.update(rec, row, time, windOf.get(row.hole), fresh ? 0 : row.born, out)
    }
    for (const [uid, rec] of [...this.live]) {
      if (!seen.has(uid)) {
        this.live.delete(uid)
        this.archiveRec(rec)
      }
    }
    return out
  }

  toJSON(): GalaxyChronicleState {
    return {
      live: [...this.live.values()].map(clone),
      archive: [...this.archive.values()].map(clone),
      lastTime: Number.isFinite(this.lastTime) ? this.lastTime : null,
    }
  }

  static fromJSON(state: GalaxyChronicleState): GalaxyChronicle {
    const chronicle = new GalaxyChronicle()
    for (const rec of state.live) {
      chronicle.live.set(rec.uid, clone(rec))
    }
    for (const rec of state.archive) {
      chronicle.archive.set(rec.uid, clone(rec))
    }
    chronicle.lastTime = state.lastTime ?? Number.NEGATIVE_INFINITY
    return chronicle
  }

  /* A galaxy the player named is the same record under a new name: its own timeline rows and the merge rows that name it take the new one. */
  private followNames(rows: readonly ChronicleRow[]): void {
    const renamed = new Map<number, string>()
    for (const row of rows) {
      const known = this.live.get(row.uid)
      if (known === undefined || known.name === row.name) {
        continue
      }
      for (const entry of known.timeline) {
        if (entry.name === known.name) {
          entry.name = row.name
        }
      }
      known.name = row.name
      renamed.set(row.uid, row.name)
    }
    if (renamed.size === 0) {
      return
    }
    for (const rec of [...this.live.values(), ...this.archive.values()]) {
      for (const entry of rec.timeline) {
        const now = entry.kind === 'merge' && entry.absorbedUid !== undefined ? renamed.get(entry.absorbedUid) : undefined
        if (entry.kind === 'merge' && now !== undefined) {
          entry.absorbed = now
        }
      }
    }
  }

  private archivedNamed(name: string): Chronicled | undefined {
    for (const rec of this.archive.values()) {
      if (rec.name === name) {
        return rec
      }
    }
    return undefined
  }

  private archiveRec(rec: Chronicled): void {
    this.archive.delete(rec.uid)
    this.archive.set(rec.uid, rec)
    while (this.archive.size > ARCHIVE_CAP) {
      const oldest = this.archive.keys().next()
      if (oldest.done === true) {
        break
      }
      this.archive.delete(oldest.value)
    }
  }

  private newRecord(row: ChronicleRow, time: number): Chronicled {
    return {
      uid: row.uid,
      name: row.name,
      type: row.type,
      stars: row.stars,
      samples: [],
      timeline: [],
      rises: [],
      typeSince: time,
      prevType: null,
      prevSince: time,
      typeLeftAt: null,
      pending: null,
      awake: awakeNow(row.holeState, null, time),
      windAt: null,
      lastAt: {},
    }
  }

  private update(rec: Chronicled, row: ChronicleRow, time: number, windAt: number | undefined, births: number, out: ChronicleEntry[]): void {
    if (windAt !== undefined && (rec.windAt === null || windAt > rec.windAt)) {
      rec.windAt = windAt
    }
    rec.stars = row.stars
    this.noteBurst(rec, births, time, out)
    if (rec.samples.length >= SAMPLE_RING) {
      rec.samples = halve(rec.samples)
    }
    rec.samples.push({ t: time, stars: row.stars, mass: row.mass, type: row.type, holeState: row.holeState })
    this.settleType(rec, row.type, time, out)
    const awake = awakeNow(row.holeState, rec.windAt, time)
    if (awake !== rec.awake && cooled(rec, 'core', time, CORE_COOLDOWN_S)) {
      rec.awake = awake
      rec.lastAt.core = time
      this.log(rec, { kind: 'core', time, uid: rec.uid, name: rec.name, awake }, out)
    }
  }

  private settleType(rec: Chronicled, observed: Morphology, time: number, out: ChronicleEntry[]): void {
    if (observed === rec.type) {
      rec.pending = null
      return
    }
    if (rec.pending === null || rec.pending.to !== observed) {
      rec.pending = { to: observed, since: time }
    }
    if (time - rec.pending.since < TYPE_HOLD_S) {
      return
    }
    rec.pending = null
    if (rec.prevType === observed && rec.typeLeftAt !== null && time - rec.typeLeftAt < WOBBLE_S) {
      this.dropLastType(rec)
      rec.type = observed
      rec.typeSince = rec.prevSince
      rec.prevType = null
      rec.typeLeftAt = null
      return
    }
    const from = rec.type
    rec.prevType = from
    rec.prevSince = rec.typeSince
    rec.typeLeftAt = time
    rec.type = observed
    rec.typeSince = time
    this.log(rec, { kind: 'type', time, uid: rec.uid, name: rec.name, from, to: observed }, out)
  }

  private dropLastType(rec: Chronicled): void {
    for (let i = rec.timeline.length - 1; i >= 0; i--) {
      if (rec.timeline[i].kind === 'type') {
        rec.timeline.splice(i, 1)
        return
      }
    }
  }

  private noteBurst(rec: Chronicled, births: number, time: number, out: ChronicleEntry[]): void {
    const recent = rec.rises.filter(([t]) => t >= time - BURST_WINDOW_S && t < time)
    const total = recent.reduce((sum, [, n]) => sum + n, 0)
    const baseline = Math.max(BURST_FLOOR, recent.length === 0 ? 0 : total / recent.length)
    rec.rises.push([time, births])
    while (rec.rises.length > RISES_CAP || (rec.rises.length > 0 && rec.rises[0][0] < time - BURST_WINDOW_S)) {
      rec.rises.shift()
    }
    if (births >= BURST_MIN_RISE && births > BURST_FACTOR * baseline && cooled(rec, 'burst', time, BURST_COOLDOWN_S)) {
      rec.lastAt.burst = time
      this.log(rec, { kind: 'burst', time, uid: rec.uid, name: rec.name, births }, out)
    }
  }

  private log(rec: Chronicled, entry: ChronicleEntry, out: ChronicleEntry[]): void {
    rec.timeline.push(entry)
    if (rec.timeline.length > TIMELINE_CAP) {
      rec.timeline.shift()
    }
    out.push(entry)
  }
}

function awakeNow(holeState: number, windAt: number | null | undefined, time: number): boolean {
  if (holeState === HOLE_STATE.atCap) {
    return true
  }
  return windAt !== null && windAt !== undefined && time - windAt < CORE_HOLD_S
}

export function restoredChronicle(state: GalaxyChronicleState | undefined): GalaxyChronicle {
  return state === undefined ? new GalaxyChronicle() : GalaxyChronicle.fromJSON(state)
}
