import type { Region } from '../../engine/region'
import { ACT_CELLS, ACT_STRENGTH_MAX, actTook, type ActKind, type ActWhy } from '../../systems/acts'
import { specFor } from '../../systems/specMemo'
import { YEARS_PER_GAME_SECOND } from '../../systems/star'
import { civWorldOf, hearNow } from '../civs'
import { seedAct } from './seed'
import { hostOfSys, keepAct, type SystemHost } from './state'
import type { ActCommand } from './types'

type Doer = (region: Region, host: SystemHost, slot: number) => ActWhy

/* A kind with no entry here does nothing yet. */
const DOERS: Partial<Record<ActKind, Doer>> = { seed: seedAct }

const whole = (value: number, below: number): boolean => Number.isInteger(value) && value >= 0 && value < below

/* What reading the world told the civs (a people risen or lost) is fed to them at once, as after the hand: the queue is never saved. */
function hear(region: Region): void {
  const w = region.installed.includes('civs') ? civWorldOf(region) : null
  if (w !== null) {
    hearNow(region, w.civYear)
  }
}

export function applyAct(region: Region, command: ActCommand): void {
  const { kind, sysId, slot, cell } = command
  const doer = DOERS[kind]
  if (doer === undefined || !whole(cell, ACT_CELLS) || !whole(sysId, Number.MAX_SAFE_INTEGER) || !whole(slot, specFor(region.seed, sysId).planets.length)) {
    return
  }
  const host = hostOfSys(region, sysId)
  const why = host === null ? 'noWorld' : doer(region, host, slot)
  hear(region)
  const year = region.civ?.year() ?? Math.floor(region.epochTime() * YEARS_PER_GAME_SECOND)
  const strength = Math.min(ACT_STRENGTH_MAX, Math.max(0, command.strength || 0))
  const act = { year, sysId, slot, cell, kind, strength, took: actTook(why), why, hostId: host?.id ?? -1 }
  /* A seed on life already carried changes nothing: it is answered and not kept. */
  const seq = why === 'carried' ? 0 : keepAct(region, act).seq
  region.events.emit('actDone', { seq, ...act })
}
