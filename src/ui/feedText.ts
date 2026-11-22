import { Kind } from '../sim/bodies'
import type { FeedRecord } from '../worker/feed'
import { formatMagnitude } from './describe'
import { GAME_MASS_PER_SUN } from '../systems/star'
import { DEATH_CLAUSE, planetLossMessage, say } from './messages'
import { tornRecord, HEART_PREFIX, haloPairText } from './feedRules'
import { noSubject } from './feedTypes'
import type { PinKey, BurstKey, FeedSubject, FeedWorld, FeedDraft, FeedEntry } from './feedTypes'

function namedStory(r: FeedRecord, clause: string, fallback: string): string {
  const name = r.names?.subject
  return (r.names?.adopted !== undefined || r.names?.saved === true) && name !== undefined ? `${name} ${clause}` : fallback
}

function deathClause(r: FeedRecord): string {
  if (r.extra?.end === 'blackHole') {
    return DEATH_CLAUSE.blackHole
  }
  if (r.extra?.supernova === true) {
    return DEATH_CLAUSE.supernova
  }
  if (r.extra?.end === 'neutronStar') {
    return DEATH_CLAUSE.neutronStar
  }
  if (r.extra?.end === 'whiteDwarf') {
    return DEATH_CLAUSE.whiteDwarf
  }
  return DEATH_CLAUSE.plain
}

function deathText(r: FeedRecord, w: FeedWorld): string {
  const suns = formatMagnitude(r.value / GAME_MASS_PER_SUN)
  return `${r.names?.subject ?? w.designation(r.subjectId)} ${deathClause(r)} · from a star of ${suns} SUN`
}

function definiteHole(label: string): string {
  return label.startsWith(HEART_PREFIX) ? `The ${label}` : label
}

function collisionText(r: FeedRecord): string | undefined {
  const names = r.names
  if (names?.subject === undefined || names.other === undefined) {
    return undefined
  }
  if (names.outcome === 'absorbs' && names.winner !== undefined) {
    const winner = names.winner === 'subject' ? names.subject : names.other
    const loser = names.winner === 'subject' ? names.other : names.subject
    return say('starAbsorbs', winner, loser, r.extra?.remnantKind === Kind.BlackHole).text
  }
  if (names.outcome === 'scattered') {
    return say('starsCollide', names.subject, names.other).text
  }
  return undefined
}

function holeEventText(r: FeedRecord, torn: boolean): string | undefined {
  const hole = r.names?.hole
  const star = r.names?.other
  if (hole === undefined || star === undefined) {
    return undefined
  }
  return torn ? say('holeTearsNamed', definiteHole(hole), star).text : say('holeSwallowsNamed', definiteHole(hole), star).text
}

function namedMerge(r: FeedRecord): string | undefined {
  const names = r.names
  if (names?.subject === undefined || names.other === undefined || names.winner === undefined || (names.adopted === undefined && names.saved !== true)) {
    return undefined
  }
  const winner = names.winner === 'subject' ? names.subject : names.other
  const loser = names.winner === 'subject' ? names.other : names.subject
  return say('starAbsorbs', winner, loser, false).text
}

function compactText(r: FeedRecord): string {
  if (r.extra?.keepKind === Kind.BlackHole) {
    return holeEventText(r, false) ?? say('blackHoleSwallows').text
  }
  const names = r.names
  if (names?.subject !== undefined && names.other !== undefined && names.winner !== undefined) {
    const winner = names.winner === 'subject' ? names.subject : names.other
    const loser = names.winner === 'subject' ? names.other : names.subject
    return say('starAbsorbs', winner, loser, false).text
  }
  return say('compactAbsorbed').text
}

export function starSubject(id: number): FeedSubject {
  return { kind: 'star', id }
}

export function describeRecord(r: FeedRecord, w: FeedWorld): { text: string; subject: FeedSubject; burst?: BurstKey } {
  switch (r.type) {
    case 'starBorn':
      return { text: say('starIgnites').text, subject: starSubject(r.subjectId), burst: 'starBorn' }
    case 'starDied':
      return { text: deathText(r, w), subject: r.otherId >= 0 ? starSubject(r.otherId) : noSubject() }
    case 'starCollision': {
      const remnant = r.extra?.remnantId
      const fallback = r.extra?.remnantKind === Kind.BlackHole ? say('mergeBlackHole').text : say('starCollision').text
      return { text: collisionText(r) ?? fallback, subject: typeof remnant === 'number' && remnant >= 0 ? starSubject(remnant) : noSubject() }
    }
    case 'blackHoleCapture': {
      const torn = tornRecord(r, w)
      const fallback = torn ? say('tidalDisruption', w.galaxyNameOfBody(r.subjectId)).text : say('blackHoleSwallows').text
      return { text: holeEventText(r, torn) ?? fallback, subject: starSubject(r.subjectId) }
    }
    case 'compactAbsorbed':
      return { text: compactText(r), subject: starSubject(r.subjectId) }
    case 'quasarWind':
      return { text: say('coreAwakens', w.galaxyNameOfBody(r.subjectId)).text, subject: starSubject(r.subjectId) }
    case 'blackHoleJet':
      return { text: say('blackHoleJet').text, subject: starSubject(r.subjectId), burst: 'jet' }
    case 'planetStripped': {
      const name = r.names?.planet ?? w.planetName(w.hostStarOf(r.subjectId) ?? r.subjectId, r.value)
      if (r.otherId >= 0 && w.bodyAt(r.otherId) !== undefined) {
        return { text: say('planetRogue', name).text, subject: { kind: 'rogue', id: r.otherId, sysId: r.subjectId, planetIndex: r.value } }
      }
      const cause = r.extra?.cause
      return { text: planetLossMessage(name, typeof cause === 'string' ? cause : undefined).text, subject: { kind: 'system', id: r.subjectId, sysId: r.subjectId, planetIndex: r.value } }
    }
    case 'rogueAbsorbed': {
      const by = w.bodyAt(r.otherId)?.kind === Kind.BlackHole ? 'black hole' : 'star'
      return { text: say('rogueSwallowed', by).text, subject: { kind: 'rogue', id: r.subjectId } }
    }
    case 'capGrew':
      return { text: say('gasRoom', r.value).text, subject: noSubject(), burst: 'cap' }
    case 'nova':
      return { text: namedStory(r, 'flares as a nova', say('nova').text), subject: starSubject(r.subjectId), burst: 'nova' }
    case 'typeIa':
      return { text: namedStory(r, 'explodes as a white dwarf supernova', say('typeIa').text), subject: starSubject(r.subjectId) }
    case 'remnantCollapsed':
      return { text: namedStory(r, 'collapses into a black hole', say('remnantCollapsed').text), subject: starSubject(r.subjectId) }
    case 'pairBroken':
      return { text: namedStory(r, 'comes apart from its partner', say('pairBroken').text), subject: starSubject(r.subjectId), burst: 'pair' }
    case 'haloEncounter':
      return { text: haloPairText('haloEncounter', r, w), subject: noSubject() }
    case 'halosMerged':
      return { text: haloPairText('haloMerged', r, w), subject: noSubject() }
    case 'holesMerged': {
      const named = namedMerge(r)
      if (named !== undefined) {
        return { text: named, subject: starSubject(r.subjectId), burst: r.extra?.central === true ? undefined : 'hole' }
      }
      if (r.extra?.central === true) {
        const a = w.galaxyNameOfBody(r.subjectId)
        const b = w.galaxyNameOfBody(r.otherId)
        return { text: say('centralHolesMerge', a ?? b, b ?? a).text, subject: starSubject(r.subjectId) }
      }
      return { text: say('holeMerge').text, subject: starSubject(r.subjectId), burst: 'hole' }
    }
  }
}

export function namesLaterOf(r: FeedRecord, w: FeedWorld): number | undefined {
  return r.type === 'holesMerged' && r.extra?.central === true && w.galaxyNameOfBody(r.subjectId) === undefined ? r.subjectId : undefined
}

/* A central merge is logged the moment it happens, before the galaxy pass has put the hole in a galaxy; the row learns the galaxy's name once it can. */
export function retextEntry(entry: FeedEntry, w: FeedWorld): boolean {
  const name = entry.namesLater === undefined ? undefined : w.galaxyNameOfBody(entry.namesLater)
  if (name === undefined) {
    return false
  }
  entry.text = say('centralHolesMerge', name, name).text
  entry.namesLater = undefined
  return true
}

export function systemOfRecord(r: FeedRecord): number {
  const sysId = r.extra?.sysId
  return typeof sysId === 'number' ? sysId : r.subjectId
}

export function pinOfRecord(r: FeedRecord, w?: FeedWorld): PinKey | undefined {
  switch (r.type) {
    case 'nova':
      return 'firstNova'
    case 'blackHoleCapture':
      return w !== undefined && tornRecord(r, w) ? 'firstTidal' : undefined
    case 'starBorn':
      return 'starBorn'
    case 'starDied':
      return r.extra?.supernova === true ? 'supernova' : undefined
    case 'holesMerged':
      return r.extra?.central === true ? 'centralMerge' : undefined
    case 'quasarWind':
      return 'firstQuasar'
    default:
      return undefined
  }
}

export function tidalGalaxyOf(r: FeedRecord, w: FeedWorld): string | undefined {
  if (r.type !== 'blackHoleCapture' || !tornRecord(r, w)) {
    return undefined
  }
  return w.galaxyNameOfBody(r.subjectId)
}

export function lossGroupOf(r: FeedRecord, w: FeedWorld): Pick<FeedDraft, 'group' | 'groupLabel' | 'cause' | 'loss'> {
  if (r.type !== 'planetStripped') {
    return {}
  }
  const cause = r.extra?.cause
  const base = { loss: true, cause: typeof cause === 'string' ? cause : undefined }
  if (w.systemHabitable(r.subjectId) || r.names?.adopted !== undefined) {
    return base
  }
  const galaxy = w.galaxyNameOfBody(r.subjectId)
  return { ...base, group: `loss:${galaxy ?? ''}`, groupLabel: galaxy }
}
