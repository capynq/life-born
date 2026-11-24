import type { FeedRecord } from '../worker/feed'

export type Letter = 'A' | 'B'
export type EndKind = 'mergedInto' | 'scattered' | 'swallowed' | 'torn' | 'typeIa' | 'lost'
export type StoryKind =
  | 'adopted' | 'giant' | 'whiteDwarf' | 'neutronStar' | 'blackHole' | 'supernova'
  | 'absorbed' | 'nova' | 'pairSplit' | 'heart' | EndKind

export interface StoryEntry {
  kind: StoryKind
  time: number
  text: string
  x: number
  y: number
}

/* The body that ended another, as the page can follow it: its id and the name the ending text gave it. */
export interface EndedBy {
  id: number
  name: string
}

export interface NameRecord {
  key: number
  origin: number
  auto: string
  given?: string
  givenShared?: boolean
  letter?: Letter
  body: number | null
  bornAt: number
  swallowed: string[]
  swallowedCount: number
  runawayFrom?: string
  adoptedAt?: number
  ended?: { kind: EndKind; time: number; x: number; y: number; by?: string; intoKey?: number }
  story: StoryEntry[]
  wasGiant?: boolean
  wasHeart?: boolean
}

export interface BookContext {
  galaxyNameOfBody(id: number): string | undefined
  heartTitleOf(holeId: number): string | null
  hostOfSystem(sysId: number): number | undefined
  massOf(id: number): number | undefined
}

export interface FeedNames {
  subject?: string
  planet?: string
  other?: string
  remnant?: string
  hole?: string
  winner?: 'subject' | 'other'
  outcome?: 'absorbs' | 'scattered' | 'swallowed' | 'torn'
  adopted?: number
  saved?: true
}

export interface CompactAbsorbedInput {
  type: 'compactAbsorbed'
  time: number
  x: number
  y: number
  keepId: number
  lostId: number
  keepKind: number
  lostKind: number
  names?: FeedNames
}

export type BookInput = FeedRecord | CompactAbsorbedInput

export interface BookChange {
  key: number
  name: string
  story: StoryEntry
  ended: boolean
}

export interface NameFrame {
  count: number
  time: number
  id: ArrayLike<number>
  kind: ArrayLike<number>
  flags: ArrayLike<number>
  holeState: ArrayLike<number>
  x?: ArrayLike<number>
  y?: ArrayLike<number>
  pairStage?: ArrayLike<number>
}

export type RenameCheck = { ok: true; name: string } | { ok: false; reason: 'tooLong' | 'badChars' | 'taken' }
export type RenameResult =
  | { ok: true; record: NameRecord; restored: boolean; changes: BookChange[] }
  | { ok: false; reason: 'tooLong' | 'badChars' | 'taken' | 'noBody' }

export type BodyRenameResult = { ok: true; name: string; restored: boolean } | { ok: false; reason: 'tooLong' | 'badChars' | 'taken' }

export interface NameBookState {
  v: 1
  records: NameRecord[]
  retired: string[]
  recent: [number, string][]
  everGiven: string[]
  bornCount: number
  shortUsed: number
  moved: [number, number][]
  endings?: [number, string][]
  used: string[]
  bodies?: [string, string][]
}

export interface SavedNames {
  v: 1
  fingerprint: string
  given: [key: number, name: string, shared: boolean][]
  everGiven: string[]
  bodies?: [ref: string, name: string][]
}
