import type { TrackerStore } from './trackerState'

const ALIAS_LIMIT = 64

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
  const old = galaxy.name
  if (next === old) {
    return true
  }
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
