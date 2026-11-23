import type { FeedRecord } from '../worker/feed'
import type { BookState } from './bookState'
import type { BookChange, FeedNames, EndKind, NameRecord } from './bookTypes'
import { addStory, adoptedOf, displayName, flagExtra, letterOf, numberExtra, pushCapped, RECENT_CAP, setCapped, STAR_LIKE, stringExtra, SWALLOWED_CAP, type At, type EndLink } from './bookHelpers'
import { birth, ensure, linkMoved, recordOfBody, repoint, retire } from './bookRegistry'

export function onBorn(s: BookState, r: FeedRecord): void {
  const rec = recordOfBody(s, r.subjectId) ?? birth(s, r.subjectId, r.time, r.x, r.y, r.subjectId)
  r.names = { subject: displayName(rec), adopted: adoptedOf(rec) }
}

export function onDied(s: BookState, r: FeedRecord, out: BookChange[]): void {
  const id = r.subjectId
  const remnantId = r.otherId
  const at: At = { time: r.time, x: r.x, y: r.y }
  const pair = flagExtra(r, 'pair')
  const which = numberExtra(r, 'which') === 1 ? 1 : 0
  const rec = recordOfBody(s, id)
  if (rec === undefined) {
    if (remnantId >= 0 && remnantId !== id) {
      const remnant = ensure(s, remnantId, at.time, at.x, at.y)
      r.names = { remnant: displayName(remnant), adopted: adoptedOf(remnant) }
    }
    return
  }
  const adopted = adoptedOf(rec)
  if (pair && remnantId === id) {
    const component = `${rec.given ?? rec.auto} ${letterOf(which)}`
    addStory(rec, 'whiteDwarf', `${component} faded into a white dwarf`, at, out)
    r.names = { subject: component, adopted }
    return
  }
  if (pair && remnantId >= 0 && remnantId !== id && rec.letter === undefined) {
    splitPair(s, rec, remnantId, which, r, out)
    return
  }
  const before = displayName(rec)
  if (remnantId < 0) {
    closeRecord(s, rec, 'lost', `${before} was lost from view`, at, out)
    r.names = { subject: before, adopted }
    return
  }
  if (remnantId !== id) {
    repoint(s, rec, remnantId)
  }
  const end = stringExtra(r, 'end')
  if (flagExtra(r, 'supernova')) {
    addStory(rec, 'supernova', `${before} exploded`, at, out)
  }
  if (end === 'neutronStar') {
    addStory(rec, 'neutronStar', `${before} is now a pulsar`, at, out)
  } else if (end === 'blackHole') {
    addStory(rec, 'blackHole', `${before} collapsed into a black hole`, at, out)
  } else if (end === 'whiteDwarf') {
    addStory(rec, 'whiteDwarf', `${before} faded into a white dwarf`, at, out)
  }
  r.names = { subject: before, remnant: displayName(rec), adopted }
}

export function onCollapsed(s: BookState, r: FeedRecord, out: BookChange[]): void {
  const rec = recordOfBody(s, r.otherId)
  if (rec === undefined) {
    return
  }
  const at: At = { time: r.time, x: r.x, y: r.y }
  const before = displayName(rec)
  repoint(s, rec, r.subjectId)
  addStory(rec, 'blackHole', `${before} collapsed into a black hole`, at, out)
  r.names = { subject: before, remnant: displayName(rec), adopted: adoptedOf(rec) }
}

function splitPair(s: BookState, rec: NameRecord, remnantId: number, which: number, r: FeedRecord, out: BookChange[]): void {
  const at: At = { time: r.time, x: r.x, y: r.y }
  const deadLetter = letterOf(which)
  const survivorLetter = letterOf(1 - which)
  const base = rec.given ?? rec.auto
  const adopted = adoptedOf(rec)
  const remnant: NameRecord = {
    key: remnantId,
    origin: rec.origin,
    auto: rec.auto,
    letter: deadLetter,
    body: remnantId,
    bornAt: at.time,
    swallowed: [],
    swallowedCount: 0,
    story: rec.story.map((entry) => ({ ...entry })),
  }
  if (rec.given !== undefined) {
    remnant.given = rec.given
    remnant.givenShared = true
  }
  if (rec.adoptedAt !== undefined) {
    remnant.adoptedAt = rec.adoptedAt
  }
  s.pending.delete(remnantId)
  s.byKey.set(remnantId, remnant)
  s.byBody.set(remnantId, remnantId)
  rec.letter = survivorLetter
  if (rec.given !== undefined) {
    rec.givenShared = true
  }
  addStory(rec, 'pairSplit', `${base} ${survivorLetter} lost its partner`, at, out)
  addStory(remnant, 'supernova', `${base} ${deadLetter} exploded`, at, out)
  r.names = {
    subject: `${base} ${deadLetter}`,
    remnant: displayName(remnant),
    other: displayName(rec),
    adopted,
  }
}

export function onCollision(s: BookState, r: FeedRecord, out: BookChange[]): void {
  const aId = r.subjectId
  const bId = r.otherId
  const at: At = { time: r.time, x: r.x, y: r.y }
  const recA = recordOfBody(s, aId)
  const recB = recordOfBody(s, bId)
  const nameA = recA === undefined ? undefined : displayName(recA)
  const nameB = recB === undefined ? undefined : displayName(recB)
  const remnantId = numberExtra(r, 'remnantId') ?? -1
  const remnantKind = numberExtra(r, 'remnantKind') ?? -1
  const heavyId = numberExtra(r, 'heavyId') ?? aId
  const names: FeedNames = { subject: nameA, other: nameB, adopted: adoptedOf(recA, recB) }
  r.names = names
  if (remnantId < 0 || !STAR_LIKE.has(remnantKind)) {
    names.outcome = 'scattered'
    if (recA !== undefined) {
      closeRecord(s, recA, 'scattered', `${nameA} collided with ${nameB ?? 'another star'} and scattered`, at, out, { by: nameB, byId: bId })
    }
    if (recB !== undefined) {
      closeRecord(s, recB, 'scattered', `${nameB} collided with ${nameA ?? 'another star'} and scattered`, at, out, { by: nameA, byId: aId })
    }
    return
  }
  const win = pickWinner(recA, recB, heavyId === aId)
  if (win === undefined) {
    ensure(s, remnantId, at.time, at.x, at.y)
    return
  }
  names.winner = win === recA ? 'subject' : 'other'
  names.outcome = 'absorbs'
  const lose = win === recA ? recB : recA
  absorb(s, win, lose, remnantId, at, out)
  names.remnant = displayName(win)
}

export function absorb(s: BookState, win: NameRecord, lose: NameRecord | undefined, survivor: number, at: At, out: BookChange[]): void {
  const winName = displayName(win)
  if (lose !== undefined) {
    const loseName = displayName(lose)
    closeRecord(s, lose, 'mergedInto', `${loseName} merged into ${winName}`, at, out, {
      by: winName,
      intoKey: win.key,
      successor: survivor >= 0 ? survivor : undefined,
    })
    pushCapped(win.swallowed, loseName, SWALLOWED_CAP)
    win.swallowedCount++
    addStory(win, 'absorbed', `${winName} absorbed ${loseName}`, at, out)
  }
  if (survivor >= 0 && win.body !== survivor) {
    repoint(s, win, survivor)
  }
  win.letter = undefined
}

export function pickWinner(a: NameRecord | undefined, b: NameRecord | undefined, heavyIsA: boolean): NameRecord | undefined {
  if (a === undefined) {
    return b
  }
  if (b === undefined) {
    return a
  }
  if (a.given !== undefined && b.given === undefined) {
    return a
  }
  if (b.given !== undefined && a.given === undefined) {
    return b
  }
  return heavyIsA ? a : b
}

export function closeRecord(s: BookState, rec: NameRecord, kind: EndKind, text: string, at: At, out: BookChange[], link: EndLink = {}): void {
  const name = displayName(rec)
  rec.ended = { kind, time: at.time, x: at.x, y: at.y }
  if (rec.body !== null) {
    setCapped(s.endings, rec.body, text, RECENT_CAP)
  }
  if (link.by !== undefined) {
    rec.ended.by = link.by
    if (link.byId !== undefined && rec.body !== null) {
      setCapped(s.endedBy, rec.body, { id: link.byId, name: link.by }, RECENT_CAP)
    }
  }
  if (link.intoKey !== undefined) {
    rec.ended.intoKey = link.intoKey
  }
  if (rec.body !== null) {
    const body = rec.body
    s.byBody.delete(body)
    setCapped(s.recent, body, name, RECENT_CAP)
    s.missingSince.delete(body)
    s.lastSeen.delete(body)
    if (link.successor !== undefined) {
      linkMoved(s, body, link.successor)
    }
    rec.body = null
  }
  retire(s, name)
  addStory(rec, kind, text, at, out)
  if (rec.adoptedAt === undefined) {
    s.byKey.delete(rec.key)
  }
}
