import type { Region } from '../../engine/region'
import { LIFE_CAUSE, mindsFall, MINDS_RUNG } from '../../systems/life'
import type { SystemRecord } from '../planetSystems/types'
import { touchLife } from './stamp'

/* The world a people was born on, when that people ends by its own hand or fades (LB-132 slice C, called from the civs' ending event at the ending's own year): its planet entry, when it still carries minds, falls one step (mindsFall) and the fall is announced with cause peopleEnded. The write is at once and reads nothing, so there is no state to carry: a save sees both the ended people and the lowered entry, or neither. The entry's `lifeAt` is left alone, so the next read of the host credits the time since it to the new rung; that is under one stride. A host that left, or a record that predates life, changes nothing. */
export function peopleEnded(region: Region, hostId: number, record: SystemRecord, slot: number): void {
  const life = record.life
  const k = life === undefined || !region.installed.includes('life') ? -1 : life.findIndex((entry) => entry.slot === slot)
  const host = region.bodies.indexOf(hostId)
  if (life === undefined || k < 0 || host < 0 || life[k].mode === 0 || life[k].rung !== MINDS_RUNG) {
    return
  }
  const entry = life[k]
  const next = mindsFall(entry)
  record.life = life.map((candidate, j) => (j === k ? next : candidate))
  touchLife(region)
  const { bodies } = region
  region.events.emit('lifeFell', { sysId: record.sysId, hostId, index: slot, from: entry.rung, to: next.rung, mode: entry.mode, cause: LIFE_CAUSE.peopleEnded, x: bodies.x[host], y: bodies.y[host] })
}
