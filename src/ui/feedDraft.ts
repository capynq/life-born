import type { GalaxyEvent } from '../galaxies/tracker'
import { isDiscFamily } from '../galaxies/morphology'
import type { ChronicleEntry } from '../galaxies/chronicle'
import type { FeedRecord } from '../worker/feed'
import { say, type Message } from './messages'
import type { BookChange } from '../names/book'
import { formatYearsShort, yearsOf } from './timeScale'
import { GALAXY_TIER, WORLD_TIER, LOGGED_BY_FEED, TOAST_PIN, TOAST_TIER, tierOfRecord } from './feedRules'
import { starSubject, describeRecord, systemOfRecord, pinOfRecord, tidalGalaxyOf, lossGroupOf, namesLaterOf } from './feedText'
import { DEFAULT_FEED_FILTER, passesFilter, noSubject } from './feedTypes'
import type { FeedTier, FeedWorld, FeedDraft, FeedEntry } from './feedTypes'
import { lookOfRecord } from './scenes/recordLook'
import { BOOK_SCENE, MESSAGE_SCENE } from './scenes/scene.constants'

export function recordDraft(r: FeedRecord, w: FeedWorld): FeedDraft {
  const made = describeRecord(r, w)
  return {
    tier: tierOfRecord(r, w),
    text: made.text,
    subject: made.subject,
    burst: made.burst,
    firstKey: r.type === 'nova' ? `nova:${systemOfRecord(r)}` : undefined,
    pin: pinOfRecord(r, w),
    ...lossGroupOf(r, w),
    tidalGalaxy: tidalGalaxyOf(r, w),
    namesLater: namesLaterOf(r, w),
    adopted: r.names?.adopted,
    time: r.time,
    x: r.x,
    y: r.y,
    look: lookOfRecord(r, w),
    source: 'sim',
  }
}

export function storyDraft(change: BookChange, body: number | null): FeedDraft {
  return {
    tier: 'notable',
    text: change.story.text,
    time: change.story.time,
    subject: body === null ? noSubject() : starSubject(body),
    x: change.story.x,
    y: change.story.y,
    adopted: change.key,
    look: { scene: BOOK_SCENE[change.story.kind] },
    source: 'sim',
  }
}

function galaxyFeed(tier: FeedTier, text: string, uid: number | undefined, w: FeedWorld): FeedDraft {
  const at = uid === undefined ? undefined : w.galaxyAt(uid)
  return {
    tier,
    text,
    time: w.now(),
    subject: uid === undefined ? noSubject() : { kind: 'galaxy', id: uid, uid },
    x: at?.x,
    y: at?.y,
    source: 'galaxy',
  }
}

export function galaxyDraft(e: GalaxyEvent, w: FeedWorld): FeedDraft {
  switch (e.type) {
    case 'formed': {
      const uid = w.galaxyUid(e.name)
      const born = uid === undefined ? undefined : w.galaxyBornAt?.(uid)
      const text = e.batch !== undefined && e.batch > 1 ? say('firstGalaxies', e.name, e.batch - 1).text : say('galaxyForms', e.name).text
      return { ...galaxyFeed(GALAXY_TIER.formed, text, uid, w), time: born ?? w.now(), pin: 'galaxyFormed' }
    }
    case 'merged':
      return { ...galaxyFeed(GALAXY_TIER.merged, say('galaxyMerging', e.into, e.absorbed).text, w.galaxyUid(e.into), w), pin: 'firstMerger' }
    case 'absorbed':
      return { ...galaxyFeed(GALAXY_TIER.absorbed, say('galaxyAbsorbs', e.into).text, w.galaxyUid(e.into), w), look: { scene: 'merge' } }
    case 'dispersed':
      return { ...galaxyFeed(GALAXY_TIER.dispersed, say('galaxyDispersed', e.name).text, undefined, w), look: { scene: 'forms' } }
  }
}

export function chronicleDraft(entry: ChronicleEntry, w: FeedWorld): FeedDraft | null {
  if (entry.kind === 'type') {
    const disc = isDiscFamily(entry.to)
    return {
      ...galaxyFeed(disc ? 'notable' : 'routine', say('galaxyBecomes', entry.name, entry.to).text, entry.uid, w),
      time: entry.time,
      pin: disc ? 'firstDisc' : undefined,
    }
  }
  if (entry.kind === 'merge') {
    return { ...galaxyFeed(GALAXY_TIER.merged, say('galaxyMerging', entry.name, entry.absorbed).text, entry.uid, w), time: entry.time, pin: 'firstMerger' }
  }
  if (entry.kind === 'burst') {
    return { ...galaxyFeed('routine', say('galaxyBursts', entry.name).text, entry.uid, w), time: entry.time }
  }
  return null
}

/* A chronicle merge only stands in for the first-merger row when the galaxy event did not make it: the halo row covered it. */
export function chronicleDrafts(entries: readonly ChronicleEntry[], w: FeedWorld, firstMergerLogged = false): FeedDraft[] {
  const drafts: FeedDraft[] = []
  let merged = firstMergerLogged
  for (const entry of entries) {
    const draft = chronicleDraft(entry, w)
    if (draft?.pin === 'firstMerger') {
      if (merged) {
        continue
      }
      merged = true
    }
    if (draft !== null) {
      drafts.push(draft)
    }
  }
  return drafts
}

export function toastDraft(message: Message, time: number): FeedDraft | null {
  if (LOGGED_BY_FEED.has(message.key)) {
    return null
  }
  const where = message.where
  const pin = TOAST_PIN[message.key]
  const scene = MESSAGE_SCENE[message.key]
  return {
    tier: TOAST_TIER[message.key] ?? 'routine',
    text: message.text,
    time: where?.time ?? time,
    ...(pin === undefined ? {} : { pin }),
    subject: where?.subject ?? noSubject(),
    ...(where === undefined ? {} : { x: where.x, y: where.y }),
    ...(scene === undefined ? {} : { look: { scene } }),
    source: 'toast',
  }
}

export function worldDraft(planetName: string, sysId: number, planetIndex: number, x: number, y: number, time: number): FeedDraft {
  return {
    tier: WORLD_TIER,
    text: say('habitableWorld', planetName).text,
    time,
    subject: { kind: 'planet', id: sysId, sysId, planetIndex },
    x,
    y,
    burst: 'world',
    pin: 'habitableWorld',
    source: 'world',
  }
}

const FOLD_PREFIX = 'fold|'

/* Rows that name no body, so the same words from any body are one repeat: a white dwarf supernova and a rogue planet swallowed. */
const NAMELESS_TEXTS: ReadonlySet<string> = new Set([say('typeIa').text, say('rogueSwallowed', 'star').text, say('rogueSwallowed', 'black hole').text])

export function folds(key: string): boolean {
  return key.startsWith(FOLD_PREFIX)
}

/* A named central merge repeats by its galaxies and text, whichever holes merged: the first one is pinned, the rest collapse into a counted row. A nameless row repeats by its text alone. */
export function repeatKeyOf(draft: FeedDraft): string | undefined {
  if (draft.pin === 'centralMerge' && draft.namesLater === undefined) {
    return `central|${draft.text}`
  }
  const plain = draft.pin === undefined && draft.adopted === undefined && draft.burst === undefined && draft.group === undefined && draft.tidalGalaxy === undefined
  if (!plain) {
    return undefined
  }
  return NAMELESS_TEXTS.has(draft.text) ? `${FOLD_PREFIX}${draft.text}` : `${draft.subject.kind}:${draft.subject.id}|${draft.text}`
}

export function countsForBadge(e: FeedEntry): boolean {
  return e.loss !== true && (e.pinned === true || e.adopted !== undefined || passesFilter(DEFAULT_FEED_FILTER, e.tier))
}

/* When a group of losses happened, as a phrase for "lost ...": "at once" for a zero span, else the span in words with its number. */
export function lostSpanText(span: number): string {
  const years = yearsOf(span)
  if (years < 1) {
    return 'at once'
  }
  return years < 2 ? 'in the last year' : `in the last ${formatYearsShort(years)}`
}

export function copyEntry(e: FeedEntry): FeedEntry {
  return { ...e, subject: { ...e.subject } }
}
