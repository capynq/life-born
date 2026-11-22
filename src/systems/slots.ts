import { findRogue } from './host'
import { hostCut, hostForming, hostMask, hostSystemId, hostsSystem, slotStatus, type HostColumns } from './lost'
import type { PlanetSpec, SystemSpec } from './types'

export type SlotState = 'present' | 'forming' | 'never' | 'stripped' | 'engulfed' | 'rogue' | 'absent'

export interface SlotFrame extends HostColumns {
  count: number
  kind: ArrayLike<number>
  flags?: ArrayLike<number>
  rogueIdx?: ArrayLike<number>
}

export interface SlotReading {
  state: SlotState
  planet: PlanetSpec | undefined
}

const ABSENT: SlotReading = { state: 'absent', planet: undefined }

/* The one answer to "is planet `planetIndex` of the host at `hostIndex` there": present, still forming, never formed, stripped or engulfed, gone rogue, or absent (no such slot, or the host does not hold a system). Every reader that reaches a planet by its index asks this. */
export function readSlot(frame: SlotFrame, hostIndex: number, spec: SystemSpec, planetIndex: number): SlotReading {
  const planet = spec.planets[planetIndex]
  if (planet === undefined || hostIndex < 0 || !hostsSystem(frame.kind[hostIndex], frame.sysId === undefined ? -1 : frame.sysId[hostIndex])) {
    return ABSENT
  }
  const condition = slotStatus(planet, hostMask(frame, hostIndex), hostCut(frame, hostIndex), hostForming(frame, hostIndex))
  if (condition === null) {
    return { state: 'present', planet }
  }
  if (condition === 'stripped' && findRogue(frame, hostSystemId(frame, hostIndex), planetIndex) >= 0) {
    return { state: 'rogue', planet }
  }
  return { state: condition, planet }
}

export function isPresent(reading: SlotReading): boolean {
  return reading.state === 'present'
}
