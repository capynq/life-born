import type { BookState } from './bookState'
import { nameTaken, reserveGiven } from './bookRegistry'
import { cleanGiven, isBlocked, NAME_CHARS, NAME_MAX } from './generate'
import type { BodyRenameResult, RenameCheck } from './bookTypes'

export function planetRef(sysId: number, planetIndex: number): string {
  return `p${sysId}.${planetIndex}`
}

export function moonRef(sysId: number, planetIndex: number, moonIndex: number): string {
  return `m${sysId}.${planetIndex}.${moonIndex}`
}

/* A name a player may give to anything that is not a star record: the same letters and length as a star's, and not another body's name; own lists the names this body may keep, others the names it may not take. */
export function checkFreeName(s: BookState, text: string, own: ReadonlySet<string>, others: ReadonlySet<string>): RenameCheck {
  const name = cleanGiven(text)
  if (name === '') {
    return { ok: true, name }
  }
  if (name.length > NAME_MAX) {
    return { ok: false, reason: 'tooLong' }
  }
  if (!NAME_CHARS.test(name) || isBlocked(name)) {
    return { ok: false, reason: 'badChars' }
  }
  const lower = name.toLowerCase()
  if (own.has(lower)) {
    return { ok: true, name }
  }
  if (others.has(lower) || nameTaken(s, lower, own)) {
    return { ok: false, reason: 'taken' }
  }
  return { ok: true, name }
}

function otherBodyNames(s: BookState, ref: string, siblings: readonly string[]): Set<string> {
  const others = new Set<string>(siblings.map((name) => name.toLowerCase()))
  for (const [other, name] of s.bodies) {
    if (other !== ref) {
      others.add(name.toLowerCase())
    }
  }
  return others
}

function ownBodyNames(s: BookState, ref: string, generated: string): Set<string> {
  const own = new Set<string>([generated.toLowerCase()])
  const given = s.bodies.get(ref)
  if (given !== undefined) {
    own.add(given.toLowerCase())
  }
  return own
}

export function checkBodyName(s: BookState, ref: string, text: string, generated: string, siblings: readonly string[]): RenameCheck {
  return checkFreeName(s, text, ownBodyNames(s, ref, generated), otherBodyNames(s, ref, siblings))
}

/* Sets or clears (empty text, or the generated name itself) the name of a planet or moon; the generated name is what the system would call it with no name given. */
export function renameBody(s: BookState, ref: string, text: string, generated: string, siblings: readonly string[]): BodyRenameResult {
  const check = checkBodyName(s, ref, text, generated, siblings)
  if (!check.ok) {
    return { ok: false, reason: check.reason }
  }
  const restored = check.name === '' || check.name.toLowerCase() === generated.toLowerCase()
  if (restored) {
    s.bodies.delete(ref)
  } else {
    s.bodies.set(ref, check.name)
    reserveGiven(s, check.name)
  }
  s.bodyVersion++
  return { ok: true, name: restored ? generated : check.name, restored }
}
