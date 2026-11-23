import { HOLE_STATE } from '../features/smbh'
import { Kind } from '../sim/bodies'
import type { FeedRecord } from '../worker/feed'
import type { BookChange, BookInput, Letter, NameRecord, StoryEntry, StoryKind } from './bookTypes'

export function displayName(r: NameRecord): string {
  const base = r.given ?? r.auto
  const lettered = r.letter !== undefined && (r.given === undefined || r.givenShared === true)
  return lettered ? `${base} ${r.letter}` : base
}

interface CompactParts {
  time: number
  x: number
  y: number
  keepId: number
  lostId: number
  keepKind: number
  lostKind: number
}

export function compactPartsOf(input: BookInput): CompactParts {
  if ('keepId' in input) {
    return input
  }
  return {
    time: input.time,
    x: input.x,
    y: input.y,
    keepId: input.subjectId,
    lostId: input.otherId,
    keepKind: numberExtra(input, 'keepKind') ?? -1,
    lostKind: numberExtra(input, 'lostKind') ?? -1,
  }
}

export const SAVE_V = 1
export const STAR_LIKE: ReadonlySet<number> = new Set([Kind.Star, Kind.BlackHole, Kind.WhiteDwarf, Kind.NeutronStar])
export const HOLE_CENTRAL: ReadonlySet<number> = new Set([HOLE_STATE.belowTarget, HOLE_STATE.atCap])
const ENDINGS: ReadonlySet<StoryKind> = new Set<StoryKind>(['mergedInto', 'scattered', 'swallowed', 'torn', 'typeIa', 'lost'])
const STORY_CAP = 40
export const SWALLOWED_CAP = 8
export const RECENT_CAP = 512
export const MOVED_CAP = 512
export const LOST_AFTER_MS = 2000
export const SUCCESSOR_HOPS = 16

export interface At {
  time: number
  x: number
  y: number
}

export interface EndLink {
  by?: string
  byId?: number
  intoKey?: number
  successor?: number
}

export function letterOf(which: number): Letter {
  return which === 0 ? 'A' : 'B'
}

export function numberExtra(r: FeedRecord, key: string): number | undefined {
  const value = r.extra?.[key]
  return typeof value === 'number' ? value : undefined
}

export function stringExtra(r: FeedRecord, key: string): string | undefined {
  const value = r.extra?.[key]
  return typeof value === 'string' ? value : undefined
}

export function flagExtra(r: FeedRecord, key: string): boolean {
  return r.extra?.[key] === true
}

export function adoptedOf(...records: (NameRecord | undefined)[]): number | undefined {
  for (const r of records) {
    if (r !== undefined && r.adoptedAt !== undefined) {
      return r.key
    }
  }
  return undefined
}

function isEnding(kind: StoryKind): boolean {
  return ENDINGS.has(kind)
}

function trimStory(list: StoryEntry[]): void {
  while (list.length > STORY_CAP) {
    const index = list.findIndex((entry) => !isEnding(entry.kind))
    if (index < 0) {
      list.shift()
    } else {
      list.splice(index, 1)
    }
  }
}

export function copyRecord(r: NameRecord): NameRecord {
  const copy: NameRecord = { ...r, swallowed: [...r.swallowed], story: r.story.map((entry) => ({ ...entry })) }
  if (r.ended !== undefined) {
    copy.ended = { ...r.ended }
  }
  return copy
}

export function pushCapped<T>(list: T[], value: T, cap: number): void {
  list.push(value)
  if (list.length > cap) {
    list.shift()
  }
}

export function setCapped<K, V>(map: Map<K, V>, key: K, value: V, cap: number): void {
  map.delete(key)
  map.set(key, value)
  if (map.size > cap) {
    const oldest = map.keys().next()
    if (!oldest.done) {
      map.delete(oldest.value)
    }
  }
}

export function addStory(rec: NameRecord, kind: StoryKind, text: string, at: At, out?: BookChange[]): void {
  if (rec.adoptedAt === undefined) {
    return
  }
  const entry: StoryEntry = { kind, time: at.time, text, x: at.x, y: at.y }
  rec.story.push(entry)
  trimStory(rec.story)
  out?.push({ key: rec.key, name: displayName(rec), story: entry, ended: isEnding(kind) })
}
