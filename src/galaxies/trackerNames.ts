import type { TrackerStore } from './trackerState'
import type { Galaxy } from './trackerTypes'

const ALIAS_LIMIT = 64
export const KEY_NAME_LIMIT = 256

/* The name a record key carries: what its galaxy shows, and auto (set only after a rename) the name it had before. */
export function noteKeyName(s: TrackerStore, galaxy: Galaxy): void {
  if (galaxy.key === undefined) {
    return
  }
  const auto = s.autoNames.get(galaxy.uid)
  s.keyNames.delete(galaxy.key)
  s.keyNames.set(galaxy.key, { name: galaxy.name, tag: galaxy.tag, ...(auto === undefined ? {} : { auto }) })
  while (s.keyNames.size > KEY_NAME_LIMIT) {
    const oldest = s.keyNames.keys().next()
    if (oldest.done === true) {
      break
    }
    s.keyNames.delete(oldest.value)
  }
}


/* Gives a galaxy a new name and keeps the names that point at it in step: the old name stays findable, the held joins and the halo's remembered name follow. */
export function applyName(s: TrackerStore, galaxy: Galaxy, next: string): void {
  const uid = galaxy.uid
  const old = galaxy.name
  s.aliases.delete(next)
  s.aliases.delete(old)
  s.aliases.set(old, uid)
  while (s.aliases.size > ALIAS_LIMIT) {
    const oldest = s.aliases.keys().next()
    if (oldest.done === true) {
      break
    }
    s.aliases.delete(oldest.value)
  }
  galaxy.name = next
  s.held = s.held.map((j) => ({
    ...j,
    into: j.winnerUid === uid ? next : j.into,
    absorbed: j.absorbed.uid === uid ? { ...j.absorbed, name: next } : j.absorbed,
  }))
  const halo = s.covering.get(uid)
  if (halo !== undefined && s.haloNames.get(halo)?.name === old) {
    s.haloNames.set(halo, { name: next, tag: galaxy.tag })
  }
}

/* A galaxy named by the player keeps its uid and so its name through the tracker's heirs; autoNames holds the name it had before, aliases the names it used to have, so older rows that carry one still find it. */
export function renameGalaxy(s: TrackerStore, uid: number, text: string): boolean {
  const galaxy = s.galaxies.find((g) => g.uid === uid)
  if (galaxy === undefined) {
    return false
  }
  const auto = s.autoNames.get(uid) ?? galaxy.name
  const next = text === '' ? auto : text
  if (next === auto) {
    s.autoNames.delete(uid)
  } else {
    s.autoNames.set(uid, auto)
  }
  if (next === galaxy.name) {
    noteKeyName(s, galaxy)
    return true
  }
  applyName(s, galaxy, next)
  noteKeyName(s, galaxy)
  return true
}

export function galaxyByName(s: TrackerStore, name: string): number | undefined {
  const live = s.galaxies.find((g) => g.name === name)
  if (live !== undefined) {
    return live.uid
  }
  const aliased = s.aliases.get(name)
  return aliased !== undefined && s.galaxies.some((g) => g.uid === aliased) ? aliased : undefined
}
