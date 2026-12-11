import { IMPACT_WATCH } from '../config'
import type { Region } from '../engine/region'
import { bombardSystem } from '../features/planetSystems/bombard'
import { isLost, recordOf } from '../features/planetSystems/record'
import type { SystemRecord } from '../features/planetSystems/types'
import { BIN_S, hazardRow, shielded, type ShieldRow } from '../systems/bombardment'
import { foldPointInto, stepsToFire, type FoldClock, type FoldPoint } from '../systems/foldStep'
import { impactorsOfBin, scratchImpactors } from '../systems/impactor'
import { YEARS_PER_GAME_SECOND } from '../systems/star'
import { IMPACT_COL, IMPACT_COLUMNS, IMPACT_FLAG, IMPACT_ROW_CAP, type ImpactTables } from './impactTables'

const NO_SHIELDS: readonly ShieldRow[] = []
const BINS_BEHIND = 1
const BINS_AHEAD = 1
const SEEN_FIELDS = 8
const SEEN = 9

/* The worker's side of the page's watched impacts (LB-129 S1 and S3): `watchImpacts` names a host, a slot and whether the page wants the clock held for a fall. Pacing data only: nothing here is saved, enters a digest or changes when or how a hit is applied. The rows are derived from the pure schedule (the open bin and the next one, a closed bin the next pass has not folded yet) with the step that folds each, and re-derived only when what they read changes: the bin, the next pass, the record's cursor, shower bin, lost and never-formed slots and shields. */
export class ImpactWatch {
  hostId = -1
  slot = -1
  armed = false
  stamp = 0
  count = 0
  readonly rows = new Float64Array(IMPACT_ROW_CAP * IMPACT_COLUMNS)
  private readonly next = new Float64Array(IMPACT_ROW_CAP * IMPACT_COLUMNS)
  private nextCount = 0
  private sentStamp = -1
  private readonly impactors = scratchImpactors()
  private readonly clock: FoldClock = { steps: 0, time: 0, epoch: 0, acc: 0 }
  private readonly point: FoldPoint = { step: 0, epoch: 0 }
  private fireStep = -1
  private readonly seen = new Float64Array(SEEN).fill(NaN)
  private readonly now = new Float64Array(SEEN)
  private seenRecord: SystemRecord | undefined = undefined
  private seenShields: unknown = undefined

  set(hostId: number | null, slot: number | null, armed: boolean): void {
    const host = hostId ?? -1
    if (host !== this.hostId) {
      this.stamp++
    }
    this.hostId = host
    this.slot = slot ?? -1
    this.armed = armed && host >= 0 && slot !== null
  }

  /* Re-derives the rows when something they read has changed since the last call. */
  refresh(region: Region): void {
    const record = this.hostId < 0 || region.bodies.indexOf(this.hostId) < 0 ? undefined : recordOf(region, this.hostId)
    const bin = Math.floor(region.time / BIN_S)
    const shields = record?.hand?.shields
    const { now, seen } = this
    now[0] = this.hostId
    now[1] = bin
    now[2] = record?.bin ?? -1
    now[3] = record?.showerBin ?? -1
    now[4] = record?.never ?? 0
    now[5] = record?.mask ?? 0
    now[6] = record?.cut ?? 0
    now[7] = record?.bornAt ?? -1
    let same = this.seenRecord === record && this.seenShields === shields && region.steps <= this.fireStep && region.steps >= seen[8]
    for (let i = 0; same && i < SEEN_FIELDS; i++) {
      same = now[i] === seen[i]
    }
    if (same) {
      return
    }
    seen.set(now.subarray(0, SEEN_FIELDS))
    seen[8] = region.steps
    this.seenRecord = record
    this.seenShields = shields
    this.derive(region, record, bin)
    this.settle()
  }

  private derive(region: Region, record: SystemRecord | undefined, bin: number): void {
    this.nextCount = 0
    this.fireStep = region.steps
    if (record === undefined) {
      return
    }
    const dt = region.config.dt
    const { clock, point } = this
    clock.steps = region.steps
    clock.time = region.time
    clock.epoch = region.epochTime()
    clock.acc = region.scheduler.accumulatorOf(bombardSystem.id)
    this.fireStep = region.steps + stepsToFire(clock, dt)
    const row = hazardRow(region.seed, record.sysId)
    if (row.planets.length === 0) {
      return
    }
    const bornAt = record.bornAt ?? -Infinity
    const cursor = record.bin ?? (record.bornAt === undefined ? bin : Math.max(0, Math.floor(record.bornAt / BIN_S)))
    const shields = (record.hand?.shields ?? NO_SHIELDS) as readonly ShieldRow[]
    const never = record.never ?? 0
    for (let b = Math.max(cursor, bin - BINS_BEHIND); b <= bin + BINS_AHEAD; b++) {
      const n = impactorsOfBin(row, b, bornAt, b === record.showerBin, this.impactors)
      if (n === 0 || !foldPointInto(point, clock, dt, b)) {
        continue
      }
      for (let k = 0; k < n; k++) {
        const hit = this.impactors[k]
        const planet = row.planets.find((candidate) => candidate.index === hit.slot)
        if (planet === undefined || ((never >>> planet.index) & 1) !== 0 || isLost(record, planet) || this.nextCount >= IMPACT_ROW_CAP) {
          continue
        }
        this.write(region, hit, shielded(shields, hit.slot, b), point)
      }
    }
  }

  private write(region: Region, hit: { key: number; bin: number; slot: number; tier: number; shower: boolean; approach: number; sizeKm: number; shape: number }, turnedAway: boolean, point: FoldPoint): void {
    const o = this.nextCount++ * IMPACT_COLUMNS
    const { next } = this
    next[o + IMPACT_COL.key] = hit.key
    next[o + IMPACT_COL.bin] = hit.bin
    next[o + IMPACT_COL.slot] = hit.slot
    next[o + IMPACT_COL.tier] = hit.tier
    next[o + IMPACT_COL.flags] = (hit.shower ? IMPACT_FLAG.shower : 0) | (turnedAway ? IMPACT_FLAG.shielded : 0)
    next[o + IMPACT_COL.hitStep] = point.step
    next[o + IMPACT_COL.hitYear] = region.civ?.yearAt(point.step) ?? point.epoch * YEARS_PER_GAME_SECOND
    next[o + IMPACT_COL.hitEpoch] = point.epoch
    next[o + IMPACT_COL.approach] = hit.approach
    next[o + IMPACT_COL.sizeKm] = hit.sizeKm
    next[o + IMPACT_COL.shape] = hit.shape
  }

  /* Makes the derived rows the current ones, and moves the stamp only when their content differs. */
  private settle(): void {
    const width = this.nextCount * IMPACT_COLUMNS
    let same = this.nextCount === this.count
    for (let i = 0; same && i < width; i++) {
      same = this.next[i] === this.rows[i]
    }
    if (!same) {
      this.rows.set(this.next.subarray(0, width))
      this.count = this.nextCount
      this.stamp++
    }
  }

  private civYear(region: Region): number | null {
    const { civ } = region
    return civ === null || civ.yearAt(region.steps) === null ? null : civ.year()
  }

  /* The row of the armed slot that the step about to run folds (hitStep = steps + 1), unshielded, or -1. Only that row can be near the clock: the one after it is a whole step (92.6 kyr) further. */
  private heldRow(region: Region, player: boolean): number {
    if (!player || !this.armed || this.civYear(region) === null) {
      return -1
    }
    this.refresh(region)
    for (let k = 0; k < this.count; k++) {
      const o = k * IMPACT_COLUMNS
      if (this.rows[o + IMPACT_COL.slot] === this.slot && this.rows[o + IMPACT_COL.hitStep] === region.steps + 1 && (this.rows[o + IMPACT_COL.flags] & IMPACT_FLAG.shielded) === 0) {
        return k
      }
    }
    return -1
  }

  /* The year the clock must stop at before the step about to run, or Infinity: the hit year minus the lead, for the armed slot's row that this very step folds, while the clock is short of it. A year the civ clock cannot reach (no civ loop) never holds. */
  holdYear(region: Region, player: boolean): number {
    const k = this.heldRow(region, player)
    if (k < 0) {
      return Infinity
    }
    const stop = this.rows[k * IMPACT_COLUMNS + IMPACT_COL.hitYear] - IMPACT_WATCH.leadYears
    return (this.civYear(region) as number) < stop ? stop : Infinity
  }

  /* The key of the row the clock is held for (within the lead of its hit, the rate ceiling applies), -1 for none. */
  holdKey(region: Region, player: boolean): number {
    const k = this.heldRow(region, player)
    if (k < 0) {
      return -1
    }
    const stop = this.rows[k * IMPACT_COLUMNS + IMPACT_COL.hitYear] - IMPACT_WATCH.leadYears
    return (this.civYear(region) as number) >= stop ? this.rows[k * IMPACT_COLUMNS + IMPACT_COL.key] : -1
  }

  /* The frame's tables: the host, the stamp, the rows only when the stamp moved since the last frame (impactCount -1 otherwise) and the hold. */
  fillFrame(region: Region, frame: ImpactTables, player: boolean): void {
    this.refresh(region)
    frame.impactHost = this.hostId
    frame.impactStamp = this.stamp
    frame.impactHold = this.holdKey(region, player)
    if (this.stamp === this.sentStamp) {
      frame.impactCount = -1
      return
    }
    this.sentStamp = this.stamp
    frame.impactCount = this.count
    frame.impactRows.set(this.rows.subarray(0, this.count * IMPACT_COLUMNS))
  }
}
