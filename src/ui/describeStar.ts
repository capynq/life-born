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
  commonEnvelope: 'common envelope',
  wdStar: 'white dwarf and star',
  accreting: 'feeding a white dwarf',
}

function sunsOf(gameMass: number): string {
  return formatMagnitude(gameMass / GAME_MASS_PER_SUN)
}

const PROGENITOR_KINDS: ReadonlySet<number> = new Set<number>([Kind.WhiteDwarf, Kind.NeutronStar])

export function solarMassText(kind: number, gameMass: number): string {
  if (PROGENITOR_KINDS.has(kind)) {
    return `from a ${sunsOf(gameMass)} M☉ star`
  }
  return `${sunsOf(gameMass)} M☉`
}

function massLine(kind: number, mass: number): string {
  if (PROGENITOR_KINDS.has(kind)) {
    return `MASS ${solarMassText(kind, mass)}`
  }
  return SOLAR_MASS_KINDS.has(kind) ? `MASS ${sunsOf(mass)} M☉` : `MASS ${formatMagnitude(mass)}`
}

export function pairCardLine(pair: PairDisplay): string {
  const note = PAIR_STAGE_NOTE[pair.stage]
  const orbit = pair.regime === 'close' ? 'planets orbit both' : 'planets orbit A'
  const parts = [`Binary · A ${sunsOf(pair.mA)} M☉ + B ${sunsOf(pair.mB)} M☉`]
  if (note !== undefined) {
    parts.push(note)
  }
  parts.push(`${formatMagnitude(pair.a0 * AU_PER_X)} AU`, orbit)
  return parts.join(' · ')
}

const SOLAR_MASS_KINDS: ReadonlySet<number> = new Set<number>([Kind.Star, Kind.BlackHole, Kind.WhiteDwarf, Kind.NeutronStar])

function noteOf(kind: number, flags: number): string | undefined {
  if (isGiant(kind, flags)) {
    return 'an old star, swollen and cooling'
  }
  switch (kind) {
    case Kind.Dust:
      return 'the raw material of stars'
    case Kind.WhiteDwarf:
      return 'the core a dead star leaves behind'
    case Kind.NeutronStar:
      return (flags & QUIET_NEUTRON_FLAG) !== 0 ? 'a dead star, spinning too slowly to beam' : 'a spinning dead star sweeping a beam'
    case Kind.BlackHole:
      return 'gravity so strong that light cannot leave'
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
  if (stage !== undefined) {
    lines.stage = `STAGE ${stage}`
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
  return `Rogue planet — ${origin} ${planetLetter(rogueIdx)}`
}

export function rogueCardLines(mass: number, age: number, origin: string, rogueIdx: number, cause: string): CardLines {
  const lines = cardLines(Kind.Planet, mass, Flag.Rogue, age)
  return {
    ...lines,
    title: rogueTitleOf(origin, rogueIdx),
    kind: `FROM ${origin} · ${cause}`,
    remnant: 'drifting, frozen',
  }
}
