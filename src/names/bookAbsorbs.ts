import { isDisruption } from '../systems/pairDisplay'
import type { FeedRecord } from '../worker/feed'
import type { BookState } from './bookState'
import type { BookContext, BookChange, BookInput, FeedNames, NameRecord } from './bookTypes'
import { addStory, adoptedOf, compactPartsOf, displayName, flagExtra, letterOf, numberExtra, pushCapped, SWALLOWED_CAP, type At } from './bookHelpers'
import { Kind } from '../sim/bodies'
import { ensure, holeLabel, recordOfBody, retire } from './bookRegistry'
import { absorb, closeRecord, pickWinner } from './bookDeaths'

export function onCapture(s: BookState, r: FeedRecord, ctx: BookContext, out: BookChange[]): void {
  const holeId = r.subjectId
  const starId = r.otherId
  const at: At = { time: r.time, x: r.x, y: r.y }
  const tidal = isDisruption(flagExtra(r, 'tidal'), ctx.massOf(holeId))
  const hole = ensure(s, holeId, at.time, at.x, at.y)
  const star = recordOfBody(s, starId)
  const label = holeLabel(s, holeId, ctx) ?? displayName(hole)
  const starName = star === undefined ? undefined : displayName(star)
  r.names = {
    subject: displayName(hole),
    other: starName,
    hole: label,
    winner: 'subject',
    outcome: tidal ? 'torn' : 'swallowed',
    adopted: adoptedOf(hole, star),
  }
  if (star !== undefined && starName !== undefined) {
    closeRecord(s, star, tidal ? 'torn' : 'swallowed', `${starName} was ${tidal ? 'torn apart by' : 'swallowed by'} ${label}`, at, out, { by: label, byId: holeId })
    remember(hole, starName)
  }
}

export function onHolesMerged(s: BookState, r: FeedRecord, out: BookChange[]): void {
  const keep = ensure(s, r.subjectId, r.time, r.x, r.y)
  const lost = recordOfBody(s, r.otherId)
  mergeCompact(s, r, r.subjectId, keep, lost, out)
}

export function onCompact(s: BookState, input: BookInput, ctx: BookContext, out: BookChange[]): void {
  const parts = compactPartsOf(input)
  const at: At = { time: parts.time, x: parts.x, y: parts.y }
  if (parts.keepKind === Kind.BlackHole) {
    const hole = ensure(s, parts.keepId, at.time, at.x, at.y)
    const victim = recordOfBody(s, parts.lostId)
    const label = holeLabel(s, parts.keepId, ctx) ?? displayName(hole)
    const victimName = victim === undefined ? undefined : displayName(victim)
    input.names = {
      subject: displayName(hole),
      other: victimName,
      hole: label,
      winner: 'subject',
      outcome: 'swallowed',
      adopted: adoptedOf(hole, victim),
    }
    if (victim !== undefined && victimName !== undefined) {
      closeRecord(s, victim, 'swallowed', `${victimName} was swallowed by ${label}`, at, out, { by: label, byId: parts.keepId })
      remember(hole, victimName)
    }
    return
  }
  const keep = ensure(s, parts.keepId, at.time, at.x, at.y)
  const lost = recordOfBody(s, parts.lostId)
  mergeCompact(s, input, parts.keepId, keep, lost, out)
}

function mergeCompact(s: BookState,
  r: BookInput,
  keepId: number,
  keep: NameRecord,
  lost: NameRecord | undefined,
  out: BookChange[],
): void {
  const at: At = { time: r.time, x: r.x, y: r.y }
  const win = pickWinner(keep, lost, true)
  const names: FeedNames = {
    subject: displayName(keep),
    other: lost === undefined ? undefined : displayName(lost),
    winner: win === keep ? 'subject' : 'other',
    outcome: 'absorbs',
    adopted: adoptedOf(keep, lost),
  }
  r.names = names
  if (win === undefined) {
    return
  }
  const lose = win === keep ? lost : keep
  absorb(s, win, lose, keepId, at, out)
}

export function onNova(s: BookState, r: FeedRecord, out: BookChange[]): void {
  const rec = recordOfBody(s, r.subjectId)
  if (rec === undefined) {
    r.names = {}
    return
  }
  r.names = { subject: displayName(rec), adopted: adoptedOf(rec) }
  if (r.value === 1 || r.value % 10 === 0) {
    addStory(rec, 'nova', `${displayName(rec)} flared as a nova`, { time: r.time, x: r.x, y: r.y }, out)
  }
}

export function onPairBroken(s: BookState, r: FeedRecord, ctx: BookContext, out: BookChange[]): void {
  const id = r.subjectId
  const typeIa = s.typeIaPending.delete(id)
  const rec = recordOfBody(s, id)
  if (rec === undefined) {
    r.names = {}
    return
  }
  const at: At = { time: r.time, x: r.x, y: r.y }
  const lost = numberExtra(r, 'lost')
  if (typeIa && lost !== undefined && rec.letter === undefined) {
    const base = rec.given ?? rec.auto
    const deadName = `${base} ${letterOf(lost)}`
    rec.letter = letterOf(1 - lost)
    if (rec.given !== undefined) {
      rec.givenShared = true
    }
    retire(s, deadName)
    addStory(rec, 'typeIa', `${deadName} ended in a supernova`, at, out)
  }
  if (rec.letter !== undefined && rec.runawayFrom === undefined) {
    rec.runawayFrom = ctx.galaxyNameOfBody(id) ?? ''
  }
  r.names = { subject: displayName(rec), adopted: adoptedOf(rec) }
}

function remember(hole: NameRecord, swallowedName: string): void {
  pushCapped(hole.swallowed, swallowedName, SWALLOWED_CAP)
  hole.swallowedCount++
}
