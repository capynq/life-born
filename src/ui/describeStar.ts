import { Flag, Kind } from '../sim/bodies'
import { GAME_MASS_PER_SUN } from '../systems/star'
import { STELLAR } from '../config'
import { AU_PER_X } from '../systems/constants'
import type { PairDisplay } from '../systems/pairDisplay'
import type { PairStageLabel } from '../systems/binary'
import { formatYears, yearsOf } from './timeScale'
import { formatMagnitude, lifeLabel } from './describeFormat'
import { planetLetter, isGiant, kindName, stageOf, QUIET_NEUTRON_FLAG } from './describeKind'
import type { CardNaming, CardLines } from './describeKind'

const PAIR_STAGE_NOTE: Partial<Record<PairStageLabel, string>> = {
  commonEnvelope: 'COMMON ENVELOPE',
  wdStar: 'WHITE DWARF AND STAR',
  accreting: 'FEEDING A WHITE DWARF',
}

function sunsOf(gameMass: number): string {
  return formatMagnitude(gameMass / GAME_MASS_PER_SUN)
}

const PROGENITOR_KINDS: ReadonlySet<number> = new Set<number>([Kind.WhiteDwarf, Kind.NeutronStar])

export function solarMassText(kind: number, gameMass: number): string {
  if (PROGENITOR_KINDS.has(kind)) {
    return `${sunsOf(gameMass)} SUN, AS A STAR`
  }
  return `${sunsOf(gameMass)} SUN`
}

function massLine(kind: number, mass: number): string {
  if (SOLAR_MASS_KINDS.has(kind)) {
    return `MASS ${solarMassText(kind, mass)}`
  }
  return `MASS ${formatMagnitude(mass)}`
}

export function pairCardLine(pair: PairDisplay): string {
  const note = PAIR_STAGE_NOTE[pair.stage]
  const orbit = pair.regime === 'close' ? 'PLANETS ORBIT BOTH' : 'PLANETS ORBIT A'
  const parts = [`BINARY · A ${sunsOf(pair.mA)} SUN + B ${sunsOf(pair.mB)} SUN`]
  if (note !== undefined) {
    parts.push(note)
  }
  parts.push(`${formatMagnitude(pair.a0 * AU_PER_X)}× EARTH'S ORBIT`, orbit)
  return parts.join(' · ')
}

const SOLAR_MASS_KINDS: ReadonlySet<number> = new Set<number>([Kind.Star, Kind.BlackHole, Kind.WhiteDwarf, Kind.NeutronStar])

function noteOf(kind: number, flags: number): string | undefined {
  if (isGiant(kind, flags)) {
    return 'An old star, swollen and cooling'
  }
  switch (kind) {
    case Kind.Dust:
      return 'The raw material of stars'
    case Kind.WhiteDwarf:
      return 'The core a dead star leaves behind'
    case Kind.NeutronStar:
      return (flags & QUIET_NEUTRON_FLAG) !== 0 ? 'A dead star, spinning too slowly to beam' : 'A spinning dead star sweeping a beam'
    case Kind.BlackHole:
      return 'Gravity so strong that light cannot leave'
  }
  return undefined
}

export function cardLines(kind: number, mass: number, flags = 0, age = 0, life = 0, naming?: CardNaming): CardLines {
  const isStar = kind === Kind.Star
  const lines: CardLines = {
    title: naming === undefined ? kindName(kind, flags) : naming.name,
    mass: massLine(kind, mass),
    age: `AGE ${formatYears(yearsOf(age))}`,
  }
  const stage = stageOf(kind, flags)
  if (stage !== undefined && stage.toUpperCase() !== kindName(kind, flags)) {
    lines.stage = `STAGE ${stage.toUpperCase()}`
  }
  if (naming !== undefined) {
    lines.naming = naming
    if (naming.beneath === undefined) {
      lines.kind = kindName(kind, flags)
    }
  }
  if (isStar) {
    lines.life = lifeLabel(isGiant(kind, flags) ? Math.max(life, STELLAR.giantFrom) : life, mass)
  }
  const note = noteOf(kind, flags)
  if (note !== undefined) {
    lines.remnant = note
  }
  return lines
}

export function rogueTitleOf(origin: string, rogueIdx: number): string {
  return `Rogue planet · ${origin} ${planetLetter(rogueIdx)}`
}

export function rogueCardLines(mass: number, age: number, origin: string, rogueIdx: number, cause: string): CardLines {
  const lines = cardLines(Kind.Planet, mass, Flag.Rogue, age)
  return {
    ...lines,
    title: rogueTitleOf(origin, rogueIdx),
    kind: `FROM ${origin} · ${cause.toUpperCase()}`,
    remnant: 'Drifting, frozen',
  }
}
