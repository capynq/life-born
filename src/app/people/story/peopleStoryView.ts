import { civName } from '../../../names/civNames'
import { STAGE } from '../../../systems/civ/config'
import { iconUrl, type CivIcon } from '../../../ui/civIcons'
import type { PeopleStoryView, StoryAge, StoryMoment } from '../../../ui/people/peopleStory.types'
import { AGE_TITLE, agoText, STORY_TEXT } from '../../../ui/people/storyText'
import { formatYearsShort } from '../../../ui/timeScale'
import type { CivBook } from '../../civBook'
import type { CivTimeline, TimelineEntry } from '../../civTimeline'
import type { WorldTold } from './worldStory'
import { LIVE_WAR_KEY } from './worldStory.constants'

/* The most moments listed: the oldest leave first. */
const MOMENTS_MAX = 60

const AGES: readonly { stage: number; icon: CivIcon }[] = [
  { stage: STAGE.rising, icon: 'rising' },
  { stage: STAGE.settled, icon: 'farms' },
  { stage: STAGE.worldwide, icon: 'cities' },
  { stage: STAGE.spacefaring, icon: 'space' },
  { stage: STAGE.starfaring, icon: 'stars' },
]
const HOME_AGE = { stage: STAGE.inward, icon: 'home' as CivIcon }

export interface StoryDeps {
  seed: number
  book: CivBook
  timeline: Pick<CivTimeline, 'entriesOf' | 'stagesOf'>
}

/* What a moment of the look-back leads to: a star or people (`at`), a picture of the home world (`world`). */
export type StoryLead = { at: TimelineEntry['place'] } | { world: string }

export interface PeopleTale {
  view: PeopleStoryView
  leads: ReadonlyMap<string, StoryLead>
}

function lastStage(stages: ReadonlyMap<number, number>): number {
  let best: number = STAGE.rising
  let year = Number.NEGATIVE_INFINITY
  for (const [stage, at] of stages) {
    if (at >= year && stage !== STAGE.ended) {
      best = stage
      year = at
    }
  }
  return best
}

function agesOf(d: StoryDeps, civ: number, told: WorldTold | null, year: number): StoryAge[] {
  const info = d.book.civs.get(civ)
  const stages = d.timeline.stagesOf(civ)
  const stage = info?.stage ?? lastStage(stages)
  const parent = info?.parent ?? d.book.epitaphs.get(civ)?.parent ?? -1
  const ladder = stage === STAGE.inward || stages.has(STAGE.inward) ? [...AGES.slice(0, 4), HOME_AGE] : parent >= 0 ? AGES.slice(4) : AGES
  const at = ladder.findIndex((one) => one.stage === stage)
  return ladder.map((one, k) => {
    const since = stages.get(one.stage) ?? (k === at ? info?.stageYear : undefined)
    const state = k < at ? 'on' : k > at ? 'off' : info === undefined ? 'on' : 'now'
    const look = told?.ages.has(one.stage) === true
    const words = [AGE_TITLE[one.icon] ?? '']
    if (state === 'off') {
      words.push(STORY_TEXT.notYet)
    } else if (since !== undefined && Number.isFinite(since)) {
      words.push(STORY_TEXT.since(agoText(formatYearsShort(Math.max(0, year - since)))))
    }
    if (look) {
      words.push(STORY_TEXT.look)
    }
    return { key: String(one.stage), icon: iconUrl(one.icon, state === 'off'), tip: words.join(' · '), state, look }
  })
}

const leadsOf = (book: CivBook, place: TimelineEntry['place']): boolean => place !== null && ('civ' in place ? book.civs.has(place.civ) : book.indexOfSys.has(place.sys))

type Dated = StoryMoment & { year: number }

/* Moments of their home world that look the same and are told at the same time ("2.6 Gyr") stand as one picture with their number; it leads to the last of them, and the window over their world steps through the rest. */
function foldAlike(list: readonly Dated[], leads: Map<string, StoryLead>): Dated[] {
  const out: Dated[] = []
  const seen = new Map<string, Dated>()
  for (const one of list) {
    const lead = leads.get(one.key)
    const like = lead !== undefined && 'world' in lead ? `${one.when} ${one.icon}` : one.key
    const first = seen.get(like)
    if (first === undefined) {
      const kept = { ...one }
      seen.set(like, kept)
      out.push(kept)
      continue
    }
    first.count = (first.count ?? 1) + 1
    first.tip = `${STORY_TEXT.alike(first.count)} · ${one.tip}`
    if (lead !== undefined) {
      leads.set(first.key, lead)
    }
  }
  return out
}

/* Everything the look-back shows of a people, the oldest moment first: what the page heard of them among the stars, and the log of their home world while it is watched. */
export function taleOf(d: StoryDeps, civ: number, told: WorldTold | null, year: number): PeopleTale {
  const leads = new Map<string, StoryLead>()
  const dated: Dated[] = []
  for (const entry of d.timeline.entriesOf(civ)) {
    const key = `s${entry.seq}`
    const goes = leadsOf(d.book, entry.place)
    if (goes) {
      leads.set(key, { at: entry.place })
    }
    const known = Number.isFinite(entry.year)
    dated.push({ key, icon: iconUrl(entry.icon, entry.dim), tip: goes ? `${entry.tip} · ${STORY_TEXT.fly}` : entry.tip, when: known ? formatYearsShort(Math.max(0, year - entry.year)) : STORY_TEXT.undated, leads: goes, year: known ? entry.year : Number.NEGATIVE_INFINITY })
  }
  for (const one of told?.moments ?? []) {
    leads.set(one.key, { world: one.key })
    dated.push({ key: one.key, icon: one.icon, tip: `${one.tip} · ${STORY_TEXT.look}`, when: formatYearsShort(Math.max(0, year - one.year)), leads: true, year: one.year })
  }
  const moments: StoryMoment[] = foldAlike(dated.sort((a, b) => a.year - b.year), leads)
    .slice(-MOMENTS_MAX)
    .map(({ year: _year, ...moment }) => moment)
  if (told !== null && told.war !== null) {
    leads.set(LIVE_WAR_KEY, { world: LIVE_WAR_KEY })
    moments.push({ key: LIVE_WAR_KEY, icon: '', pair: told.war.pair, tip: told.war.tip, when: STORY_TEXT.now, leads: true })
  }
  const earlier = (told?.earlier ?? []).map((one) => ({ key: String(one.rec), emblem: one.emblem ?? '', tip: one.tip, leads: one.peak !== null }))
  return { view: { name: civName(d.seed, civ), earlier, ages: agesOf(d, civ, told, year), moments }, leads }
}
