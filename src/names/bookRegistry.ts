import type { BookState } from './bookState'
import type { BookContext, NameRecord } from './bookTypes'
import { addStory, displayName, MOVED_CAP, setCapped } from './bookHelpers'
import { candidateName, isUsableName, MAX_ATTEMPTS, tierFor, type Tier } from './generate'

let warnedUnknown = false

export function recordOfBody(s: BookState, id: number): NameRecord | undefined {
  const key = s.byBody.get(id)
  return key === undefined ? undefined : s.byKey.get(key)
}

export function nameOfBody(s: BookState, id: number): string | undefined {
  const rec = recordOfBody(s, id)
  if (rec !== undefined) {
    return displayName(rec)
  }
  return s.recent.get(id)
}

export function baseOfBody(s: BookState, id: number): string | undefined {
  const rec = recordOfBody(s, id)
  return rec === undefined ? undefined : rec.given ?? rec.auto
}

export function repoint(s: BookState, rec: NameRecord, body: number): void {
  if (rec.body !== null) {
    s.byBody.delete(rec.body)
    linkMoved(s, rec.body, body)
  }
  s.byBody.set(body, rec.key)
  rec.body = body
}

export function linkMoved(s: BookState, from: number, to: number): void {
  if (from !== to) {
    setCapped(s.moved, from, to, MOVED_CAP)
  }
}

export function ensure(s: BookState, id: number, now: number, x = 0, y = 0): NameRecord {
  const known = recordOfBody(s, id)
  if (known !== undefined) {
    return known
  }
  if (!warnedUnknown) {
    warnedUnknown = true
    console.warn(`names: body ${id} had no name record and was registered on sight`)
  }
  return birth(s, id, now, x, y, id)
}

export function birth(s: BookState, key: number, now: number, x: number, y: number, origin: number): NameRecord {
  const pending = s.pending.get(key)
  const auto = allocate(s, key, pending?.name)
  s.bornCount++
  const rec: NameRecord = {
    key,
    origin,
    auto,
    body: key,
    bornAt: now,
    swallowed: [],
    swallowedCount: 0,
    story: [],
  }
  s.byKey.set(key, rec)
  s.byBody.set(key, key)
  if (pending !== undefined) {
    s.pending.delete(key)
    rec.given = pending.name
    rec.givenShared = pending.shared
    rec.adoptedAt = now
    addStory(rec, 'adopted', `You named this star ${pending.name}`, { time: now, x, y })
  }
  return rec
}

function allocate(s: BookState, id: number, ownName: string | undefined): string {
  const own = ownName?.toLowerCase()
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const tier: Tier = tierFor(attempt, s.shortUsed)
    const name = candidateName(s.seed, id, attempt, tier)
    if (isUsableName(name, s.used, own)) {
      claim(s, name, tier)
      return name
    }
  }
  return fallbackName(s, id)
}

function fallbackName(s: BookState, id: number): string {
  const stem = candidateName(s.seed, id, 0, 'deep')
  let n = s.bornCount
  let name = `${stem} ${n}`
  while (s.used.has(name.toLowerCase())) {
    n++
    name = `${stem} ${n}`
  }
  claim(s, name, 'deep')
  return name
}

function claim(s: BookState, name: string, tier: Tier): void {
  s.used.add(name.toLowerCase())
  if (tier === 'short') {
    s.shortUsed++
  }
}

export function retire(s: BookState, name: string): void {
  s.retired.push(name)
  s.used.add(name.toLowerCase())
}

export function reserveGiven(s: BookState, name: string): void {
  const lower = name.toLowerCase()
  s.used.add(lower)
  if (!s.everGiven.some((existing) => existing.toLowerCase() === lower)) {
    s.everGiven.push(name)
  }
}

export function holeLabel(s: BookState, holeId: number, ctx: BookContext): string | undefined {
  return ctx.heartTitleOf(holeId) ?? nameOfBody(s, holeId)
}

export function ownNames(s: BookState, forKey: number): Set<string> {
  const own = new Set<string>()
  const rec = s.byKey.get(forKey)
  if (rec !== undefined) {
    own.add(rec.auto.toLowerCase())
    if (rec.given !== undefined) {
      own.add(rec.given.toLowerCase())
    }
    own.add(displayName(rec).toLowerCase())
  }
  return own
}

export function nameTaken(s: BookState, lower: string, own: ReadonlySet<string>): boolean {
  if (own.has(lower)) {
    return false
  }
  if (s.used.has(lower)) {
    return true
  }
  for (const rec of s.byKey.values()) {
    if (rec.body !== null && displayName(rec).toLowerCase() === lower) {
      return true
    }
  }
  return false
}
