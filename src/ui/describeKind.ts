import { Flag, Kind } from '../sim/bodies'
import { isBrownDwarf } from '../systems/rareStars'
import { BROWN_WORDS } from './rareWords.constants'
import { lowerFirst } from './sentence'

const KIND_NAMES: ReadonlyMap<number, string> = new Map<number, string>([
  [Kind.Dust, 'Gas cloud'],
  [Kind.Planet, 'Planet'],
  [Kind.Star, 'Star'],
  [Kind.BlackHole, 'Black hole'],
  [Kind.Comet, 'Comet'],
  [Kind.DarkMatter, 'Dark matter'],
  [Kind.Probe, 'Probe'],
  [Kind.WhiteDwarf, 'White dwarf'],
  [Kind.NeutronStar, 'Pulsar'],
  [Kind.Halo, 'Halo'],
])

/* A display-only flag the card and tooltip add to a neutron star's flags once the sim says it no longer beams, so the page stops calling it a pulsar. */
export const QUIET_NEUTRON_FLAG = 8

const FIRST_PLANET_CODE = 'b'.charCodeAt(0)

export const NO_LONGER_IN_VIEW = 'No longer in view'

export function endedStatusText(ending: string | undefined): string {
  return ending ?? NO_LONGER_IN_VIEW
}

export interface CardNaming {
  name: string
  tag: string
  generated: string
  editable: boolean
  beneath?: string
  adopted?: boolean
}

export interface PairFactsText {
  masses: readonly [string, string]
  apart: string
  turn: string
  story: readonly string[]
  /* The distance and the turn in one line. */
  line: string
}

export interface CardLines {
  title: string
  kind?: string
  mass?: string
  age?: string
  stage?: string
  life?: string
  metals?: string
  metalsTip?: string
  barren?: string
  remnant?: string
  spin?: string
  feed?: string
  pair?: string
  /* The surface of one star of a pair. */
  heat?: string
  /* A pair as a whole: what is known of the two together. */
  two?: PairFactsText
  naming?: CardNaming
  notes?: string[]
}

const SWALLOWED_LISTED = 2

const SWALLOWED_ALL = 3

export function swallowedNote(names: readonly string[], count: number): string | undefined {
  if (count <= 0 || names.length === 0) {
    return undefined
  }
  if (count <= SWALLOWED_ALL) {
    return `Swallowed ${joinNames(names.slice(-count))}`
  }
  const listed = names.slice(-SWALLOWED_LISTED)
  return `Swallowed ${listed.join(', ')} and ${count - listed.length} more`
}

function joinNames(names: readonly string[]): string {
  if (names.length <= 1) {
    return names.join('')
  }
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

export function runawayNote(from: string | undefined): string | undefined {
  if (from === undefined) {
    return undefined
  }
  return from === '' ? 'Runaway' : `Runaway from ${from}`
}

export function namedHoverText(naming: Pick<CardNaming, 'name' | 'tag'>, kindText: string): string {
  return `${naming.name} · ${lowerFirst(kindText)} · ${naming.tag}`
}

export function planetLetter(index: number): string {
  return String.fromCharCode(FIRST_PLANET_CODE + index)
}

export function isGiant(kind: number, flags: number): boolean {
  return kind === Kind.Star && (flags & Flag.Giant) !== 0
}

/* With its mass a star too light to burn has its true name. */
export function kindName(kind: number, flags = 0, mass = 0): string {
  if (isGiant(kind, flags)) {
    return 'Red giant'
  }
  if (kind === Kind.NeutronStar && (flags & QUIET_NEUTRON_FLAG) !== 0) {
    return 'Neutron star'
  }
  return kind === Kind.Star && isBrownDwarf(mass) ? BROWN_WORDS.name : (KIND_NAMES.get(kind) ?? 'Body')
}

export function describe(kind: number, mass: number, flags = 0): string {
  return `${kindName(kind, flags)} · ${mass.toFixed(1)}`
}

export function speedLabel(speed: number, paused: boolean): string {
  if (paused) {
    return 'Paused'
  }
  return `${Math.round(speed * 100) / 100}×`
}

export function stageOf(kind: number, flags = 0): string | undefined {
  if (isGiant(kind, flags)) {
    return 'red giant'
  }
  switch (kind) {
    case Kind.Star:
      return 'main sequence'
    case Kind.WhiteDwarf:
      return 'white dwarf'
    case Kind.NeutronStar:
      return (flags & QUIET_NEUTRON_FLAG) !== 0 ? 'neutron star' : 'pulsar'
    case Kind.BlackHole:
      return 'black hole'
  }
  return undefined
}
