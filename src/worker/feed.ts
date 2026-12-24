import type { SimEvent } from '../engine/events'
import type { FeedNames } from '../names/book'

export const FEED_TYPES = [
  'starBorn',
  'starDied',
  'starCollision',
  'blackHoleCapture',
  'blackHoleJet',
  'planetStripped',
  'rogueAbsorbed',
  'capGrew',
  'nova',
  'typeIa',
  'pairBroken',
  'haloEncounter',
  'halosMerged',
  'holesMerged',
  'compactAbsorbed',
  'quasarWind',
  'remnantCollapsed',
] as const

export type FeedType = (typeof FEED_TYPES)[number]

export interface FeedRecord {
  type: FeedType
  time: number
  subjectId: number
  otherId: number
  x: number
  y: number
  value: number
  extra?: Record<string, number | string | boolean>
  names?: FeedNames
}

export const JET_MIN_INTERVAL = 10
export const QUASAR_QUIET_S = 300
const NO_ID = -1

export function toFeedRecords(events: readonly SimEvent[], lastJetAt: Map<number, number>, lastWindAt: Map<number, number> = new Map()): FeedRecord[] {
  const out: FeedRecord[] = []
  for (const event of events) {
    switch (event.type) {
      case 'quasarWind': {
        const last = lastWindAt.get(event.holeId)
        lastWindAt.set(event.holeId, event.time)
        if (last !== undefined && event.time >= last && event.time - last < QUASAR_QUIET_S) {
          break
        }
        out.push({ type: 'quasarWind', time: event.time, subjectId: event.holeId, otherId: NO_ID, x: event.x, y: event.y, value: event.mass, extra: { meals: event.meals } })
        break
      }
      case 'remnantCollapsed':
        out.push({ type: 'remnantCollapsed', time: event.time, subjectId: event.newId, otherId: event.id, x: event.x, y: event.y, value: event.mass })
        break
      case 'starBorn':
        out.push({ type: 'starBorn', time: event.time, subjectId: event.id, otherId: NO_ID, x: event.x, y: event.y, value: event.mass, extra: { z: event.z } })
        break
      case 'starDied':
        out.push({
          type: 'starDied',
          time: event.time,
          subjectId: event.id,
          otherId: event.remnantId,
          x: event.x,
          y: event.y,
          value: event.mass,
          extra: event.pair === true ? { end: event.end, supernova: event.supernova, pair: true, which: event.which ?? 0 } : { end: event.end, supernova: event.supernova },
        })
        break
      case 'starCollision':
        out.push({
          type: 'starCollision',
          time: event.time,
          subjectId: event.aId,
          otherId: event.bId,
          x: event.x,
          y: event.y,
          value: event.mass,
          extra: { remnantId: event.remnantId, remnantKind: event.remnantKind, heavyId: event.heavyId },
        })
        break
      case 'blackHoleCapture':
        out.push({
          type: 'blackHoleCapture',
          time: event.time,
          subjectId: event.holeId,
          otherId: event.starId,
          x: event.x,
          y: event.y,
          value: event.mass,
          extra: { tidal: event.tidal, angle: event.angle },
        })
        break
      case 'nova':
        out.push({
          type: 'nova',
          time: event.time,
          subjectId: event.id,
          otherId: NO_ID,
          x: event.x,
          y: event.y,
          value: event.count,
          extra: { sysId: event.sysId, core: event.core },
        })
        break
      case 'typeIa':
        out.push({
          type: 'typeIa',
          time: event.time,
          subjectId: event.id,
          otherId: NO_ID,
          x: event.x,
          y: event.y,
          value: event.core,
        })
        break
      case 'pairBroken':
        out.push({
          type: 'pairBroken',
          time: event.time,
          subjectId: event.id,
          otherId: NO_ID,
          x: event.x,
          y: event.y,
          value: 0,
          extra: { cause: event.cause, regime: event.regime, lost: event.lost },
        })
        break
      case 'blackHoleJet': {
        const last = lastJetAt.get(event.id)
        if (last !== undefined && event.time - last < JET_MIN_INTERVAL) {
          break
        }
        lastJetAt.set(event.id, event.time)
        out.push({
          type: 'blackHoleJet',
          time: event.time,
          subjectId: event.id,
          otherId: NO_ID,
          x: event.x,
          y: event.y,
          value: event.mass,
          extra: { angle: event.angle },
        })
        break
      }
      case 'planetStripped':
        out.push({
          type: 'planetStripped',
          time: event.time,
          subjectId: event.sysId,
          otherId: event.rogueId ?? NO_ID,
          x: event.x,
          y: event.y,
          value: event.index,
          extra: { cause: event.cause },
        })
        break
      case 'rogueAbsorbed':
        out.push({
          type: 'rogueAbsorbed',
          time: event.time,
          subjectId: event.rogueId,
          otherId: event.byId,
          x: event.x,
          y: event.y,
          value: 0,
        })
        break
      case 'compactAbsorbed':
        out.push({
          type: 'compactAbsorbed',
          time: event.time,
          subjectId: event.keepId,
          otherId: event.lostId,
          x: event.x,
          y: event.y,
          value: event.mass,
          extra: { keepKind: event.keepKind, lostKind: event.lostKind },
        })
        break
      case 'capGrew':
        out.push({ type: 'capGrew', time: event.time, subjectId: NO_ID, otherId: NO_ID, x: 0, y: 0, value: event.cap, extra: { previous: event.previous } })
        break
      case 'haloEncounter':
        out.push({ type: 'haloEncounter', time: event.time, subjectId: event.aUid, otherId: event.bUid, x: event.x, y: event.y, value: 0 })
        break
      case 'halosMerged':
        out.push({
          type: 'halosMerged',
          time: event.time,
          subjectId: event.keepUid,
          otherId: event.lostUid,
          x: 0,
          y: 0,
          value: event.massKeep + event.massLost,
        })
        break
      case 'holesMerged':
        out.push({
          type: 'holesMerged',
          time: event.time,
          subjectId: event.keepId,
          otherId: event.lostId,
          x: event.x,
          y: event.y,
          value: event.massKeep + event.massLost,
          extra: { central: event.central },
        })
        break
      default:
        break
    }
  }
  return out
}

export class FeedQueue {
  private readonly items: FeedRecord[] = []

  push(records: readonly FeedRecord[]): void {
    this.items.push(...records)
  }

  take(limit: number = this.items.length): FeedRecord[] {
    return this.items.splice(0, limit)
  }

  peek(): FeedRecord[] {
    return this.items.slice()
  }

  get size(): number {
    return this.items.length
  }
}
