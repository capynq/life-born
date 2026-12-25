import { areTouching } from '../render/touchingShape'
import { Flag, Kind } from '../sim/bodies'
import { AU_PER_X } from '../systems/constants'
import type { PairDisplay } from '../systems/pairDisplay'
import type { PairStageLabel } from '../systems/binary'
import { isBrownDwarf } from '../systems/rareStars'
import { BROWN_WORDS } from './rareWords.constants'
import { starClassOf } from './starClass'
import { formatYears, yearsOf } from './timeScale'
import { lowerFirst } from './sentence'
import { formatMagnitude, lifeLabel } from './describeFormat'
import { massLabel } from './describePlanet'
import { centralHoleSuns, massSunsText, pairSuns, sunsText, sunsWords } from './massScale'
import { planetLetter, isGiant, kindName, stageOf, QUIET_NEUTRON_FLAG } from './describeKind'
import type { CardNaming, CardLines } from './describeKind'
import { HOLE_NOTES, NEUTRON_NOTES } from './remnantWords.constants'

const PAIR_STAGE_NOTE: Partial<Record<PairStageLabel, string>> = {
  commonEnvelope: 'common envelope',
  wdStar: 'white dwarf and star',
  accreting: 'feeding a white dwarf',
}

export const BINARY_KIND = 'Binary · two stars'

export const TOUCHING_KIND = 'Touching stars'

/* What a pair is: its two may share a skin, and one of them may be too light to be a star. */
export function binaryKind(pair: PairDisplay): string {
  return areTouching(pair) ? TOUCHING_KIND : isBrownDwarf(pair.mB) && !isBrownDwarf(pair.mA) ? BROWN_WORDS.pair : BINARY_KIND
}

const PROGENITOR_KINDS: ReadonlySet<number> = new Set<number>([Kind.WhiteDwarf, Kind.NeutronStar])

/* A remnant with a known progenitor shows its own mass and the mass its star had, each on the one scale; one without shows its own only, never a made-up progenitor. */
export function solarMassText(kind: number, gameMass: number, progenitor = 0, central = false): string {
  if (central && kind === Kind.BlackHole) {
    return `${sunsWords(centralHoleSuns(gameMass))} Sun`
  }
  const own = `${massSunsText(kind, gameMass)} Sun`
  if (PROGENITOR_KINDS.has(kind) && progenitor > 0) {
    return `${own} · ${massSunsText(Kind.Star, progenitor)} Sun when a star`
  }
  return own
}

function massLine(kind: number, mass: number, progenitor: number, central: boolean): string {
  if (SOLAR_MASS_KINDS.has(kind)) {
    return `Mass ${solarMassText(kind, mass, progenitor, central)}`
  }
  return `Mass ${formatMagnitude(mass)}`
}

export function pairMassText(pair: PairDisplay): string {
  const { a, b } = pairSuns(pair)
  return `${sunsText(a + b)} Sun · A + B`
}

/* Which of the two its planets go round. */
export function pairPlanetsLine(pair: PairDisplay): string {
  return pair.regime === 'close' ? 'Planets orbit both' : 'Planets orbit A'
}

export function pairCardLine(pair: PairDisplay): string {
  const note = PAIR_STAGE_NOTE[pair.stage]
  const { a, b } = pairSuns(pair)
  const parts = [`Binary · A ${sunsText(a)} Sun + B ${sunsText(b)} Sun`]
  if (note !== undefined) {
    parts.push(note)
  }
  parts.push(`${formatMagnitude(pair.a0 * AU_PER_X)}× Earth's orbit`, pairPlanetsLine(pair))
  return parts.join(' · ')
}

/* The stage line of a pair, which follows both stars: a dead A beside a living B, or a common envelope the pair is spiralling in through. A pair that has not yet lost a star keeps the single-star stage. */
export function pairStageText(pair: PairDisplay, giant: boolean): string | undefined {
  if (pair.stage === 'commonEnvelope') {
    return 'Stage common envelope · spiralling in'
  }
  if (pair.stage === 'wdStar' || pair.stage === 'accreting') {
    return `Stage A white dwarf, B ${giant ? 'red giant' : isBrownDwarf(pair.mB) ? 'brown dwarf' : 'main sequence'}`
  }
  return undefined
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
      return (flags & QUIET_NEUTRON_FLAG) !== 0 ? 'A dead star, spinning too slowly to beam' : NEUTRON_NOTES.pulsar
    case Kind.BlackHole:
      return HOLE_NOTES.quiet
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

/* The page knows when a remnant formed, not how long its star had lived by then, so one that had a star behind it is given no age: only how long it has been what it is. */
function remnantAge(kind: number, flags: number, age: number, progenitor: number): { age?: string; stage?: string } {
  if (!PROGENITOR_KINDS.has(kind) || !(progenitor > 0)) {
    return { age: `Age ${formatYears(yearsOf(age))}` }
  }
  return { stage: `Stage ${lowerFirst(kindName(kind, flags))} for ${formatYears(yearsOf(age))}` }
}

export function cardLines(kind: number, mass: number, flags = 0, age = 0, life = 0, naming?: CardNaming, source: CardSource = {}): CardLines {
  const isStar = kind === Kind.Star
  const remnant = remnantAge(kind, flags, age, source.progenitor ?? 0)
  const lines: CardLines = {
    title: naming === undefined ? kindName(kind, flags, mass) : naming.name,
    mass: source.pair === undefined ? massLine(kind, mass, source.progenitor ?? 0, source.central === true) : `Mass ${pairMassText(source.pair)}`,
  }
  if (remnant.age !== undefined) {
    lines.age = remnant.age
  }
  const stage = stageOf(kind, flags)
  if (remnant.stage !== undefined) {
    lines.stage = remnant.stage
  } else if (stage !== undefined && stage !== lowerFirst(kindName(kind, flags))) {
    lines.stage = `Stage ${stage}`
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
  if (isStar && source.pair === undefined && isBrownDwarf(mass)) {
    return { ...lines, stage: BROWN_WORDS.stage, life: undefined, remnant: BROWN_WORDS.note }
  }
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
    kind: `From ${origin} · ${cause}`,
    remnant: 'Drifting, frozen',
  }
}
