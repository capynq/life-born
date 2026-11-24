import { HEAVY_END_S, RESPONSE } from '../systems/bombardment'
import { formsAt, hasEnvelope, isGiant } from '../systems/formation'
import type { PlanetSpec } from '../systems/types'
import { formatYearsShort, yearsOf } from './timeScale'

const MYR = 1e6

export function myrOf(gameSeconds: number): number {
  return yearsOf(gameSeconds) / MYR
}

function myrLabel(myr: number): string {
  return formatYearsShort(Math.max(1, Math.round(myr)) * MYR)
}

/* The strip's tooltip for a slot that has not formed yet: the time left for it, from the host's age. */
export function formingNote(worldSeed: number, sysId: number, planet: Pick<PlanetSpec, 'index' | 'composition'>, hostAge: number): string {
  const left = myrOf(Math.max(0, formsAt(worldSeed, sysId, planet) - hostAge))
  return `forming · about ${myrLabel(left)} to go`
}

export function formingLeftMyr(worldSeed: number, sysId: number, planets: readonly PlanetSpec[], hostAge: number): number[] {
  return planets.map((planet) => myrOf(Math.max(0, formsAt(worldSeed, sysId, planet) - hostAge)))
}

export interface ImpactHistory {
  time: number
  bornAt: number
  hit: number
}

export interface HistoryInput {
  worldSeed: number
  sysId: number
  planets: readonly PlanetSpec[]
  lost: number
  impacts?: ImpactHistory
}

/* The bombardment part of the line: how long the heavy era of the youngest target lasts, and when the last ocean-boiling impact on a world that is there came. Both come from the frame's columns, not from re-running the schedule. */
function bombardmentParts(worldSeed: number, sysId: number, planets: readonly PlanetSpec[], impacts: ImpactHistory): string[] {
  const parts: string[] = []
  const forms = planets.filter((planet) => RESPONSE[planet.composition].target).map((planet) => formsAt(worldSeed, sysId, planet))
  if (impacts.bornAt >= 0 && forms.length > 0) {
    const left = impacts.bornAt + Math.max(...forms) + HEAVY_END_S - impacts.time
    if (left > 0 && impacts.time >= impacts.bornAt + Math.min(...forms)) {
      parts.push(`heavy bombardment, ends in about ${myrLabel(myrOf(left))}`)
    }
  }
  if (impacts.hit > 0) {
    const bin = Math.floor(impacts.hit / 16) - 1
    parts.push(`last ocean-boiling impact ${myrLabel(myrOf(Math.max(0, impacts.time - (bin + 1))))} ago`)
  }
  return parts
}

/* One line under the strip: by when each kind of world is done forming, and how many formed worlds were lost. It is derived from the formation rule alone, so there is no event log behind it. */
export function systemHistory(input: HistoryInput): string | undefined {
  const { worldSeed, sysId, planets, lost } = input
  if (planets.length === 0) {
    return undefined
  }
  const parts: string[] = []
  const gassy = planets.filter(hasEnvelope)
  const rocky = planets.filter((planet) => !hasEnvelope(planet))
  if (gassy.length > 0) {
    const label = gassy.every(isGiant) ? 'giants' : 'gas worlds'
    parts.push(`${label} by ${myrLabel(myrOf(Math.max(...gassy.map((planet) => formsAt(worldSeed, sysId, planet)))))}`)
  }
  if (rocky.length > 0) {
    parts.push(`rocky worlds by ${myrLabel(myrOf(Math.max(...rocky.map((planet) => formsAt(worldSeed, sysId, planet)))))}`)
  }
  if (lost > 0) {
    parts.push(lost === 1 ? '1 world lost' : `${lost} worlds lost`)
  }
  if (input.impacts !== undefined) {
    parts.push(...bombardmentParts(worldSeed, sysId, planets, input.impacts))
  }
  return parts.join(' · ')
}
