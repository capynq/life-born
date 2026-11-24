import type { GalaxySource } from './cluster'
import type { HaloHint } from './haloRows'
import { NO_KEY, ownerKeysOf, resolveKey, votesOf, type KeyVote } from './recordLink'
import { applyName, KEY_NAME_LIMIT, noteKeyName } from './trackerNames'
import type { KeyName, TrackerStore } from './trackerState'
import type { Galaxy } from './trackerTypes'

export const NO_KEYS: ReadonlySet<number> = new Set<number>()

function nameTaken(s: TrackerStore, name: string, except: number): boolean {
  return s.galaxies.some((g) => g.uid !== except && g.name === name)
}

/* The galaxy of a group that carries a key: the one that carried it last pass (or a key that merged into it), else the one holding most of it. */
function holderOf(s: TrackerStore, key: number, group: readonly Galaxy[], votes: ReadonlyMap<number, KeyVote>, before: ReadonlyMap<number, number>): Galaxy {
  const direct = group.find((g) => before.get(g.uid) === key)
  if (direct !== undefined) {
    return direct
  }
  const lineage = group.find((g) => {
    const old = before.get(g.uid)
    return old !== undefined && resolveKey(s.merged, s.liveKeys, old) === key
  })
  if (lineage !== undefined) {
    return lineage
  }
  return [...group].sort((a, b) => (votes.get(b.uid)?.held ?? 0) - (votes.get(a.uid)?.held ?? 0) || a.uid - b.uid)[0]
}

/* The galaxy takes the key's name; when it was the outline winner of a join with the galaxy that carried that name, the two swap, so the join reads "old name merged into key's name". */
function adopt(s: TrackerStore, galaxy: Galaxy, entry: KeyName): void {
  const was = { name: galaxy.name, tag: galaxy.tag }
  if (galaxy.name !== entry.name) {
    applyName(s, galaxy, entry.name)
    s.held = s.held.map((j) => (j.winnerUid === galaxy.uid && j.absorbed.name === entry.name ? { ...j, absorbed: { ...j.absorbed, ...was } } : j))
  }
  galaxy.tag = entry.tag
  if (entry.auto === undefined) {
    s.autoNames.delete(galaxy.uid)
  } else {
    s.autoNames.set(galaxy.uid, entry.auto)
  }
}

/* A galaxy carries the name its record key holds. The first galaxy to carry a key locks its name onto it, and from then on the key's name follows the key: a galaxy that is new this pass, or that arrives on the key through a merger, takes it. The one exception is a name the player gave this galaxy, which a name the player did not give the key does not replace. A name another live galaxy already shows is never taken; that galaxy then carries no key. */
function nameFor(s: TrackerStore, galaxy: Galaxy, fresh: ReadonlySet<number>): boolean {
  const key = galaxy.key
  const entry = key === undefined ? undefined : s.keyNames.get(key)
  const keepsOwn = entry !== undefined && !fresh.has(galaxy.uid) && s.autoNames.has(galaxy.uid) && entry.auto === undefined
  if (entry === undefined || keepsOwn || (entry.name === galaxy.name && entry.tag === galaxy.tag)) {
    noteKeyName(s, galaxy)
    return true
  }
  if (nameTaken(s, entry.name, galaxy.uid)) {
    return false
  }
  adopt(s, galaxy, entry)
  return true
}

/* One pass: each galaxy that holds at least half its stellar members inside one record's halo links to that record (the sim's owner rule, run on the halo rows of the frame). Galaxies with no record yet keep their names and link on a later pass. */
export function linkRecords(s: TrackerStore, source: GalaxySource, halos: readonly HaloHint[], keys: ReadonlySet<number>, before: ReadonlyMap<number, number>, fresh: ReadonlySet<number>): void {
  s.liveKeys = keys
  if (keys.size === 0 || halos.length === 0) {
    return
  }
  const votes = votesOf(s.galaxies, ownerKeysOf(source, halos), keys)
  const groups = new Map<number, Galaxy[]>()
  for (const g of s.galaxies) {
    const vote = votes.get(g.uid)
    if (vote !== undefined) {
      groups.set(vote.key, [...(groups.get(vote.key) ?? []), g])
    }
  }
  for (const [key, group] of groups) {
    const holder = holderOf(s, key, group, votes, before)
    holder.key = key
    if (!nameFor(s, holder, fresh)) {
      delete holder.key
    }
  }
}

/* The sim merged a halo into another: the lost key now resolves to the kept one, and its name stays for "merged into". */
export function noteMerge(s: TrackerStore, lost: number, kept: number): void {
  if (lost === kept || lost === NO_KEY) {
    return
  }
  s.merged.delete(lost)
  s.merged.set(lost, kept)
  while (s.merged.size > KEY_NAME_LIMIT) {
    const oldest = s.merged.keys().next()
    if (oldest.done === true) {
      break
    }
    s.merged.delete(oldest.value)
  }
}
