import type { EndedBy, NameRecord } from './bookTypes'

export interface BookState {
  seed: number
  byKey: Map<number, NameRecord>
  byBody: Map<number, number>
  used: Set<string>
  recent: Map<number, string>
  moved: Map<number, number>
  pending: Map<number, { name: string; shared: boolean }>
  pairBodies: Set<number>
  missingSince: Map<number, number>
  lastSeen: Map<number, { x: number; y: number }>
  typeIaPending: Set<number>
  endings: Map<number, string>
  endedBy: Map<number, EndedBy>
  bodies: Map<string, string>
  bodyVersion: number
  everGiven: string[]
  retired: string[]
  bornCount: number
  shortUsed: number
}

export function createBookState(seed: number): BookState {
  return {
    seed,
    byKey: new Map<number, NameRecord>(),
    byBody: new Map<number, number>(),
    used: new Set<string>(),
    recent: new Map<number, string>(),
    moved: new Map<number, number>(),
    pending: new Map<number, { name: string; shared: boolean }>(),
    pairBodies: new Set<number>(),
    missingSince: new Map<number, number>(),
    lastSeen: new Map<number, { x: number; y: number }>(),
    typeIaPending: new Set<number>(),
    endings: new Map<number, string>(),
    endedBy: new Map<number, EndedBy>(),
    bodies: new Map<string, string>(),
    bodyVersion: 0,
    everGiven: [],
    retired: [],
    bornCount: 0,
    shortUsed: 0,
  }
}
