import { GAME_MASS_PER_SUN, YEARS_PER_GAME_SECOND } from '../systems/star'
import { aimCometInto, cometAtInto, cometDrawnOffsetInto, emptyAim, emptyCometState } from '../systems/comet'
import type { Offset, SystemSpec } from '../systems/types'
import { emptyImpactDrawSet, type ImpactDrawSet, type ImpactItem } from '../render/impactTypes'
import { indexOfId } from '../ui/selection'
import type { SimClient } from '../worker/client'
import { IMPACT_COL, IMPACT_FLAG, IMPACT_COLUMNS, ImpactTablesStore } from '../worker/impactTables'
import type { FrameData } from '../worker/protocol'
import { isSlow } from './visualClock'
import { yearsToHit } from './impactClock'
import { drawnOrbitRadius } from '../systems/drawn'
import { hostMask, hostCut, hostForming, slotStatus } from '../systems/lost'
import { IMPACT_AFTERGLOW_MS, IMPACT_INCOMING_STEP_YEARS, IMPACT_LEAD_YEARS, IMPACT_REACH_EDGE, IMPACT_REACH_FULL, IMPACT_REACH_LEAD, IMPACT_SHOWN_ALPHA } from './impact.constants'

export interface ImpactLookDeps {
  client: Pick<SimClient, 'watchImpacts'>
  lookup: { systemAround(starId: number): SystemSpec }
}

/* What one tick tells the owner: the frame, the visual clock, the system-view alpha, the wall time, the selected star's body id when it hosts a system (else null), the selected planet's slot (a comet counts as its target) and whether the one automatic slow-down is armed. */
export interface ImpactInput {
  frame: FrameData
  systemTime: number
  systemAlpha: number
  at: number
  star: number | null
  slot: number | null
  armed: boolean
}

const offset: Offset = { dx: 0, dy: 0 }
const near = emptyCometState()
const far = emptyCometState()

/* 1 inside IMPACT_REACH_FULL / IMPACT_REACH_EDGE of the reach, falling to 0 at it. */
export function shownWithin(distance: number, reach: number): number {
  const full = (reach * IMPACT_REACH_FULL) / IMPACT_REACH_EDGE
  return distance <= full ? 1 : distance >= reach ? 0 : (reach - distance) / (reach - full)
}

function blankItem(): ImpactItem {
  return {
    key: 0,
    slot: 0,
    tier: 3,
    shower: false,
    shielded: false,
    sizeKm: 0,
    shape: 0,
    hitStep: 0,
    hitYear: 0,
    hitEpoch: 0,
    aim: emptyAim(),
    years: 0,
    dx: 0,
    dy: 0,
    rAU: 0,
    tx: 1,
    ty: 0,
    endDx: 0,
    endDy: 0,
    inX: 1,
    inY: 0,
    reach: 0,
    shown: 0,
    landed: false,
    landedAt: 0,
    glow: 0,
  }
}

/* The one page owner of the watched host's impactors (LB-129 P1) and the one sender of `watchImpacts`. The watched host is the selected star's body id while its system is at system zoom or deeper (the alpha at which planets are picked), else none; the slot is the selected planet's. Every frame is taken into an ImpactTablesStore as it arrives (the worker ships the rows once per stamp, and a skipped frame must not lose them), so `attach` hooks the client's per-frame callback. The rows become items with their path built once per stamp and again when the clock crosses the cosmic rung, aimed at the moment the planets are drawn at the hit (the world year at the slow rungs, the epoch time at the cosmic one; the two clocks differ by about a game-s, several px on an inner orbit); each tick moves them along the visual clock. A row that landed stays a short afterglow for the flash; a row that left the table any other way is dropped with no flash. At galaxy and universe zoom nothing is held and nothing runs per frame. */
export class ImpactLook {
  readonly store = new ImpactTablesStore()
  readonly set: ImpactDrawSet = emptyImpactDrawSet()
  private sent: { host: number | null; slot: number | null; armed: boolean } | null = null
  private parsedStamp = -1
  private parsedHost = -1
  private parsedSlow = false
  private readonly pool: ImpactItem[] = []
  private readonly keep: ImpactItem[] = []

  constructor(private readonly d: ImpactLookDeps) {}

  /* Takes every frame the client receives into the store, after any callback already set. */
  attach(client: { onFrame: ((frame: FrameData) => void) | null }): void {
    const before = client.onFrame
    client.onFrame = (frame) => {
      before?.(frame)
      this.store.take(frame)
    }
  }

  get host(): number {
    return this.set.hostId
  }

  /* The live (not yet landed) impactor with this row key, or undefined. */
  liveItem(key: number): ImpactItem | undefined {
    for (const item of this.set.items) {
      if (item.key === key && !item.landed) {
        return item
      }
    }
    return undefined
  }

  /* The impactor of a slot that is landing now or in afterglow, for the close-up's flash. */
  landedOf(slot: number): ImpactItem | undefined {
    for (const item of this.set.items) {
      if (item.slot === slot && item.landed) {
        return item
      }
    }
    return undefined
  }

  step(input: ImpactInput): void {
    const host = input.star !== null && input.systemAlpha >= IMPACT_SHOWN_ALPHA ? input.star : null
    const slot = host === null ? null : input.slot
    this.send(host, slot, host !== null && slot !== null && input.armed)
    if (host === null || this.store.host !== host) {
      this.drop()
      return
    }
    if (this.set.hostId !== host || this.store.stamp !== this.parsedStamp || this.store.host !== this.parsedHost || isSlow(input.frame) !== this.parsedSlow) {
      this.rebuild(input, host)
    }
    this.advance(input)
  }

  private send(host: number | null, slot: number | null, armed: boolean): void {
    const was = this.sent
    if (was !== null && was.host === host && was.slot === slot && was.armed === armed) {
      return
    }
    this.sent = { host, slot, armed }
    this.d.client.watchImpacts(host, slot, armed)
  }

  private drop(): void {
    for (const item of this.set.items) {
      this.pool.push(item)
    }
    this.set.items.length = 0
    this.set.hostId = -1
    this.parsedStamp = -1
    this.parsedHost = -1
  }

  private take(): ImpactItem {
    return this.pool.pop() ?? blankItem()
  }

  private rebuild(input: ImpactInput, host: number): void {
    const { store } = this
    const { frame } = input
    const items = this.set.items
    const sameHost = this.set.hostId === host
    const slow = isSlow(frame)
    const spec = this.d.lookup.systemAround(host)
    const at = indexOfId(frame.id, frame.count, host)
    const suns = at >= 0 ? frame.mass[at] / GAME_MASS_PER_SUN : 1
    const next = this.keep
    next.length = 0
    let outer = 0
    for (const p of spec.planets) {
      outer = p.wide === true ? outer : Math.max(outer, drawnOrbitRadius(p.x * (1 + p.e)))
    }
    for (let k = 0; k < store.count; k++) {
      const key = store.field(k, 'key')
      const slot = store.field(k, 'slot')
      const planet = spec.planets.find((p) => p.index === slot)
      if (planet === undefined) {
        continue
      }
      let item: ImpactItem | undefined = sameHost ? items.find((i) => i.key === key && !i.landed) : undefined
      if (item === undefined) {
        item = this.take()
        item.landed = false
        item.landedAt = 0
        item.glow = 0
      } else {
        items.splice(items.indexOf(item), 1)
      }
      const row = k * IMPACT_COLUMNS
      item.key = key
      item.slot = slot
      item.tier = store.rows[row + IMPACT_COL.tier]
      item.shower = (store.rows[row + IMPACT_COL.flags] & IMPACT_FLAG.shower) !== 0
      item.shielded = (store.rows[row + IMPACT_COL.flags] & IMPACT_FLAG.shielded) !== 0
      item.sizeKm = store.rows[row + IMPACT_COL.sizeKm]
      item.shape = store.rows[row + IMPACT_COL.shape]
      item.hitStep = store.rows[row + IMPACT_COL.hitStep]
      item.hitYear = store.rows[row + IMPACT_COL.hitYear]
      item.hitEpoch = store.rows[row + IMPACT_COL.hitEpoch]
      aimCometInto(item.aim, planet, slow ? item.hitYear / YEARS_PER_GAME_SECOND : item.hitEpoch, store.rows[row + IMPACT_COL.approach], suns)
      cometDrawnOffsetInto(offset, item.aim, IMPACT_LEAD_YEARS)
      item.reach = Math.max(outer, Math.hypot(offset.dx, offset.dy) * IMPACT_REACH_LEAD) * IMPACT_REACH_EDGE
      this.readEnd(item)
      next.push(item)
    }
    for (const gone of items) {
      const landing = sameHost && !gone.landed && !gone.shielded && input.frame.steps >= gone.hitStep && this.targetStands(input.frame, spec, host, gone.slot)
      if (landing) {
        gone.landed = true
        gone.landedAt = input.at
      }
      if (sameHost && gone.landed && input.at - gone.landedAt < IMPACT_AFTERGLOW_MS) {
        next.push(gone)
      } else {
        this.pool.push(gone)
      }
    }
    items.length = 0
    for (const item of next) {
      items.push(item)
    }
    next.length = 0
    this.set.hostId = host
    this.parsedStamp = store.stamp
    this.parsedHost = store.host
    this.parsedSlow = slow
  }

  /* Whether a hit that reached its step had a world to land on: the host is still in the frame and the target slot is neither stripped, engulfed, never formed nor still forming. */
  private targetStands(frame: FrameData, spec: SystemSpec, host: number, slot: number): boolean {
    const at = indexOfId(frame.id, frame.count, host)
    const planet = spec.planets.find((p) => p.index === slot)
    return at >= 0 && planet !== undefined && slotStatus(planet, hostMask(frame, at), hostCut(frame, at), hostForming(frame, at)) === null
  }

  /* The target's drawn offset at the hit and the side the comet comes from. */
  private readEnd(item: ImpactItem): void {
    cometDrawnOffsetInto(offset, item.aim, 0)
    item.endDx = offset.dx
    item.endDy = offset.dy
    cometAtInto(near, item.aim, 0)
    cometAtInto(far, item.aim, IMPACT_INCOMING_STEP_YEARS)
    const dx = far.dx - near.dx
    const dy = far.dy - near.dy
    const len = Math.hypot(dx, dy)
    item.inX = len === 0 ? near.tx : dx / len
    item.inY = len === 0 ? near.ty : dy / len
  }

  private advance(input: ImpactInput): void {
    const { frame, systemTime, at } = input
    const slow = isSlow(frame)
    const items = this.set.items
    let kept = 0
    for (const item of items) {
      if (!item.landed && !item.shielded && frame.steps >= item.hitStep) {
        if (!this.targetStands(frame, this.d.lookup.systemAround(this.set.hostId), this.set.hostId, item.slot)) {
          this.pool.push(item)
          continue
        }
        item.landed = true
        item.landedAt = at
      }
      if (item.landed) {
        const age = at - item.landedAt
        if (age >= IMPACT_AFTERGLOW_MS) {
          this.pool.push(item)
          continue
        }
        item.glow = 1 - age / IMPACT_AFTERGLOW_MS
        item.years = 0
      } else {
        item.years = yearsToHit(item.hitYear, item.hitEpoch, systemTime, slow)
      }
      cometAtInto(near, item.aim, item.years)
      cometDrawnOffsetInto(offset, item.aim, item.years)
      item.dx = offset.dx
      item.dy = offset.dy
      item.rAU = near.rAU
      item.tx = near.tx
      item.ty = near.ty
      item.shown = shownWithin(Math.hypot(item.dx, item.dy), item.reach)
      items[kept++] = item
    }
    items.length = kept
  }
}
