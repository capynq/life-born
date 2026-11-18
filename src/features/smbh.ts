import { SMBH } from '../config'

export const VENT_COUNTER = 'ventedToVoid'

export interface VentStall {
  holeId: number
  excess: number
  since: number
}

export interface VentLedger {
  ventedToVoid: number
  stalls: VentStall[]
}

export interface HoleSpot {
  id: number
  mass: number
  distance: number
}

export interface HolesMerged {
  keepId: number
  lostId: number
  x: number
  y: number
  massKeep: number
  massLost: number
}

export interface HaloEncounter {
  aUid: number
  bUid: number
  x: number
  y: number
}

export interface HalosMerged {
  keepUid: number
  lostUid: number
  massKeep: number
  massLost: number
}

export function targetFor(hostMass: number): number {
  return Math.max(SMBH.floorMass, SMBH.share * hostMass)
}

export function isCentral(hole: HoleSpot, rt: number, holes: readonly HoleSpot[]): boolean {
  const radius = SMBH.centralFraction * rt
  if (hole.distance > radius) {
    return false
  }
  for (const other of holes) {
    if (other.id === hole.id || other.distance > radius) {
      continue
    }
    if (other.mass > hole.mass || (other.mass === hole.mass && other.id < hole.id)) {
      return false
    }
  }
  return true
}
