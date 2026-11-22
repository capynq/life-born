import { displayName, type EndKind, type NameRecord, type StoryEntry } from '../names/book'
import { ageAt, formatYearsShort, yearsOf, type CosmicClock } from './timeScale'

const HOLDER_ENDINGS: ReadonlySet<EndKind> = new Set<EndKind>(['mergedInto', 'swallowed', 'torn'])
const ENDING_PHRASE: Record<EndKind, string> = {
  mergedInto: 'merged into',
  scattered: 'scattered after a collision',
  swallowed: 'swallowed by',
  torn: 'torn apart by',
  typeIa: 'ended when its white dwarf exploded',
  lost: 'lost from view',
}

export interface YourStarRow {
  key: number
  name: string
  state: string
  ended: boolean
  body: number | null
  story: readonly StoryEntry[]
}

export function yourStarRows(records: readonly NameRecord[], stateOf: (r: NameRecord) => string): YourStarRow[] {
  return records
    .filter((r) => r.adoptedAt !== undefined)
    .sort((a, b) => Number(a.ended !== undefined) - Number(b.ended !== undefined) || (b.adoptedAt ?? 0) - (a.adoptedAt ?? 0) || a.key - b.key)
    .map((r) => ({ key: r.key, name: displayName(r), state: stateOf(r), ended: r.ended !== undefined, body: r.body, story: r.story }))
}

function definiteHolder(by: string): string {
  return by.startsWith('Heart of ') ? `the ${by}` : by
}

export function endingLine(r: NameRecord, clock: CosmicClock): string {
  const ended = r.ended
  if (ended === undefined) {
    return ''
  }
  const holder = ended.by !== undefined && HOLDER_ENDINGS.has(ended.kind) ? ` ${definiteHolder(ended.by)}` : ''
  return `${ENDING_PHRASE[ended.kind]}${holder} · ${formatYearsShort(yearsOf(ageAt(ended.time, clock)))}`
}

export function livingLine(kind: string, galaxy: string | undefined): string {
  const parts = [kind.toLowerCase(), galaxy === undefined || galaxy === '' ? '' : `in ${galaxy}`].filter((part) => part !== '')
  return parts.join(' · ')
}

