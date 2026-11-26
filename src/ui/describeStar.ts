import { Flag, Kind } from '../sim/bodies'
import { starLifetimeYears } from '../systems/star'
import { AU_PER_X } from '../systems/constants'
import { livingIsB, type PairDisplay } from '../systems/pairDisplay'
import type { PairStageLabel } from '../systems/binary'
import { starClassOf } from './starClass'
import { formatYears, yearsOf } from './timeScale'
import { formatMagnitude, lifeLabel } from './describeFormat'
import { massLabel } from './describePlanet'
import { centralHoleSuns, massSunsText, pairSuns, sunsText, sunsWords } from './massScale'
import { planetLetter, isGiant, kindName, stageOf, QUIET_NEUTRON_FLAG } from './describeKind'
import type { CardNaming, CardLines } from './describeKind'

const PAIR_STAGE_NOTE: Partial<Record<PairStageLabel, string>> = {
  commonEnvelope: 'COMMON ENVELOPE',
  wdStar: 'WHITE DWARF AND STAR',
  accreting: 'FEEDING A WHITE DWARF',
}

export const BINARY_KIND = 'BINARY · TWO STARS'

const PROGENITOR_KINDS: ReadonlySet<number> = new Set<number>([Kind.WhiteDwarf, Kind.NeutronStar])

/* A remnant with a known progenitor shows its own mass and the mass its star had, each on the one scale; one without (an old save) shows its own only, never a made-up progenitor. */
export function solarMassText(kind: number, gameMass: number, progenitor = 0, central = false): string {
  if (central && kind === Kind.BlackHole) {
    return `${sunsWords(centralHoleSuns(gameMass))} SUN`
  }
  const own = `${massSunsText(kind, gameMass)} SUN`
  if (PROGENITOR_KINDS.has(kind) && progenitor > 0) {
    return `${own} · ${massSunsText(Kind.Star, progenitor)} SUN WHEN A STAR`
  }
  return own
}

function massLine(kind: number, mass: number, progenitor: number, central: boolean): string {
  if (SOLAR_MASS_KINDS.has(kind)) {
    return `MASS ${solarMassText(kind, mass, progenitor, central)}`
  }
  return `MASS ${formatMagnitude(mass)}`
}

export function pairMassText(pair: PairDisplay): string {
  const { a, b } = pairSuns(pair)
  return `${sunsText(a + b)} SUN · A + B`
}

export function pairCardLine(pair: PairDisplay): string {
  const note = PAIR_STAGE_NOTE[pair.stage]
  const orbit = pair.regime === 'close' ? 'PLANETS ORBIT BOTH' : 'PLANETS ORBIT A'
  const { a, b } = pairSuns(pair)
  const parts = [`BINARY · A ${sunsText(a)} SUN + B ${sunsText(b)} SUN`]
  if (note !== undefined) {
    parts.push(note)
  }
  parts.push(`${formatMagnitude(pair.a0 * AU_PER_X)}× EARTH'S ORBIT`, orbit)
  return parts.join(' · ')
}

/* The stage line of a pair, which follows both stars: a dead A beside a living B, or a common envelope the pair is spiralling in through. A pair that has not yet lost a star keeps the single-star stage. */
export function pairStageText(pair: PairDisplay, giant: boolean): string | undefined {
  if (pair.stage === 'commonEnvelope') {
    return 'STAGE COMMON ENVELOPE · SPIRALLING IN'
  }
  if (pair.stage === 'wdStar' || pair.stage === 'accreting') {
    return `STAGE A WHITE DWARF, B ${giant ? 'RED GIANT' : 'MAIN SEQUENCE'}`
  }
  return undefined
}

/* Once A has died, the time-left and TURNS rows come from B's fuel and spin; they say so, since the pair's name and mass rows are for both. Metals are the one cloud's, shared by both stars, so that row is left as it is. */
export function tagLivingStar(lines: Pick<CardLines, 'life' | 'spin'>, pair: PairDisplay): void {
  if (!livingIsB(pair)) {
    return
  }
  if (lines.life !== undefined) {
    lines.life = `${lines.life} · STAR B`
  }
  if (lines.spin !== undefined) {
    lines.spin = `${lines.spin} · STAR B`
  }
}

const SOLAR_MASS_KINDS: ReadonlySet<number> = new Set<number>([Kind.Star, Kind.BlackHole, Kind.WhiteDwarf, Kind.NeutronStar, Kind.Dust])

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

/* What a card needs beyond the body's own columns: a remnant's progenitor mass, the mass whose lifetime the star's time left runs on (a pair's primary, not the pair's total), and whether the body is a pair, whose mass row is the sum of both stars. */
export interface CardSource {
  progenitor?: number
  lifeMass?: number
  pair?: PairDisplay
  central?: boolean
}

/* A remnant's own age counts from its birth as a remnant; the body is older by the years its star lived. */
function remnantAge(kind: number, flags: number, age: number, progenitor: number): { age: string; stage?: string } {
  if (!PROGENITOR_KINDS.has(kind) || !(progenitor > 0)) {
    return { age: `AGE ${formatYears(yearsOf(age))}` }
  }
  return {
    age: `AGE ${formatYears(yearsOf(age) + starLifetimeYears(progenitor))}`,
    stage: `STAGE ${kindName(kind, flags)} FOR ${formatYears(yearsOf(age))}`,
  }
}

export function cardLines(kind: number, mass: number, flags = 0, age = 0, life = 0, naming?: CardNaming, source: CardSource = {}): CardLines {
  const isStar = kind === Kind.Star
  const remnant = remnantAge(kind, flags, age, source.progenitor ?? 0)
  const lines: CardLines = {
    title: naming === undefined ? kindName(kind, flags) : naming.name,
    mass: source.pair === undefined ? massLine(kind, mass, source.progenitor ?? 0, source.central === true) : `MASS ${pairMassText(source.pair)}`,
    age: remnant.age,
  }
  const stage = stageOf(kind, flags)
  if (remnant.stage !== undefined) {
    lines.stage = remnant.stage
  } else if (stage !== undefined && stage.toUpperCase() !== kindName(kind, flags)) {
    lines.stage = `STAGE ${stage.toUpperCase()}`
  }
  if (naming !== undefined) {
    lines.naming = naming
    if (naming.beneath === undefined) {
      lines.kind = isStar && !isGiant(kind, flags) ? starClassOf(mass) : kindName(kind, flags)
    }
  }
  if (isStar) {
    lines.life = lifeLabel(life, source.lifeMass ?? mass)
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

export function rogueCardLines(massEarth: number | undefined, age: number, origin: string, rogueIdx: number, cause: string): CardLines {
  const lines = cardLines(Kind.Planet, 0, Flag.Rogue, age)
  return {
    ...lines,
    mass: massEarth === undefined ? undefined : massLabel(massEarth),
    title: rogueTitleOf(origin, rogueIdx),
    kind: `FROM ${origin} · ${cause.toUpperCase()}`,
    remnant: 'Drifting, frozen',
  }
}
