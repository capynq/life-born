import { CIV_FLAG } from '../features/civs/frame'
import { civName } from '../names/civNames'
import { STAGE } from '../systems/civ/config'
import { emblemUrl, iconUrl, type CivIcon } from '../ui/civIcons'
import type { StripHeir, StripMark, StripSegment, StripView } from '../ui/watchStrip'
import type { CivBook } from './civBook'
import { STAGE_LOOK } from './civRoster'
import type { CivTimeline, TimelineEntry } from './civTimeline'
import { riseEndOf } from './theirPace'
import { areaOf, countOf } from './watchStripArea'

/* The watch strip's picture of one civ (LB-124 watch): its ladder of stages as segments that fill as it climbs, and its timeline entries as pictograms at their years inside their stage's segment. Stages behind it keep only their rare beats; the stage it is in shows everything. The stage it is in takes most of the width; the stages behind it stay readable; the stages ahead are thin. Inside the current stage a pictogram sits at its year between the stage's start and now (or the stage's expected end, so the fill grows); an entry known only as a bit (after a reload) is spread evenly in its stage. */

export interface StripDeps {
  seed: number
  book: CivBook
  timeline: CivTimeline
  hueOf(civ: number, ended: boolean): string
  patternOf?(civ: number): number
  /* The civ watching handed over from (the parent that shattered), shown for a moment; -1 for none. */
  from?: number
}

const LADDER: readonly { stage: number; icon: CivIcon; tip: string }[] = [
  { stage: STAGE.rising, icon: 'rising', tip: 'Minds are rising' },
  { stage: STAGE.settled, icon: 'farms', tip: 'Farms and villages' },
  { stage: STAGE.worldwide, icon: 'cities', tip: 'Cities cover the world' },
  { stage: STAGE.spacefaring, icon: 'space', tip: 'In space' },
  { stage: STAGE.starfaring, icon: 'stars', tip: 'Among the stars' },
]
const HOME = { stage: STAGE.inward, icon: 'home' as CivIcon, tip: 'Stayed home' }

/* Typical home stage lengths in years (A2 to A4), for the fill of a stage whose end the page cannot know. */
const NOMINAL: Readonly<Record<number, number>> = { [STAGE.settled]: 10_000, [STAGE.worldwide]: 225, [STAGE.spacefaring]: 2_300 }
const ICE_LEAP = 5
const WEIGHT_PASSED = 1
const WEIGHT_NOW = 4
const WEIGHT_AHEAD = 0.45
const MAX_MARKS = 18
const MIN_GAP = 0.03
/* Inside an open-ended stage (among the stars, stayed home) the years of the last few events are a sliver of a stage a billion years long, so its pictograms sit in order, evenly, up to the now line. */
const RANK_FROM = 0.06
const FILL_CAP = 0.94
/* The rare beats (turning points, a stage, contact, a breakaway, a lost world, the end) draw larger than the patterns; stars won and lost are a count and an area line, not pictograms (watchStripArea). */
const RARE: ReadonlySet<string> = new Set(['stage', 'tpOpen', 'tpDecide', 'ask', 'contact', 'split', 'lostWorld', 'ended', 'found'])

function ladderOf(stage: number, parent: number, inwardSeen: boolean): typeof LADDER {
  const steps = stage === STAGE.inward || inwardSeen ? [...LADDER.slice(0, 4), HOME] : LADDER
  return parent >= 0 ? steps.slice(4) : steps
}

export function stripViewOf(d: StripDeps, civ: number, year: number): StripView | null {
  const info = d.book.civs.get(civ)
  const epitaph = d.book.epitaphs.get(civ)
  if (info === undefined && epitaph === undefined) {
    return null
  }
  const ended = info === undefined
  const stages = d.timeline.stagesOf(civ)
  const entries = d.timeline.entriesOf(civ)
  const stage = info?.stage ?? lastStage(stages)
  const ladder = ladderOf(stage, info?.parent ?? -1, stages.has(STAGE.inward))
  const at = Math.max(0, ladder.findIndex((s) => s.stage === stage))
  const hue = d.hueOf(civ, ended)
  const riseEnd = info === undefined ? null : riseEndOf(d.seed, { id: info.id, parent: info.parent, stage: info.stage, stageYear: info.stageYear, born: info.born, ice: false })
  const startOf = (k: number): number => {
    const s = ladder[k]
    const heard = stages.get(s.stage)
    if (heard !== undefined) {
      return heard
    }
    if (s.stage === STAGE.rising && info !== undefined) {
      return info.born
    }
    return s.stage === info?.stage ? info.stageYear : Number.NaN
  }
  const segments: StripSegment[] = []
  const spans: { from: number; to: number; fill: number }[] = []
  ladder.forEach((s, k) => {
    const state = ended ? (k <= at ? 'on' : 'off') : k < at ? 'on' : k === at ? 'now' : 'off'
    const from = startOf(k)
    let to = k < ladder.length - 1 ? startOf(k + 1) : Number.NaN
    let fill = state === 'on' ? 1 : 0
    if (ended && k === at) {
      to = epitaph?.ended ?? year
    }
    if (state === 'now') {
      const nominal = s.stage === STAGE.rising ? (riseEnd ?? Number.NaN) - from : (NOMINAL[s.stage] ?? Number.NaN) * (s.stage === STAGE.spacefaring && info !== undefined && (info.flags & CIV_FLAG.ice) !== 0 ? ICE_LEAP : 1)
      const span = Number.isFinite(nominal) && nominal > 0 ? Math.max(nominal, year - from) : year - from
      to = from + span
      fill = Number.isFinite(nominal) && nominal > 0 ? Math.min(FILL_CAP, (year - from) / span) : 1
    }
    spans.push({ from, to, fill })
    segments.push({ stage: s.stage, icon: iconUrl(s.icon, state === 'off'), tip: s.tip + (state === 'now' ? ' (now)' : state === 'on' ? '' : ' (not yet)'), state, weight: state === 'now' ? WEIGHT_NOW : state === 'on' ? WEIGHT_PASSED : WEIGHT_AHEAD, fill })
  })
  const total = segments.reduce((sum, s) => sum + s.weight, 0)
  const offsets: number[] = []
  let acc = 0
  for (const s of segments) {
    offsets.push(acc / total)
    acc += s.weight
  }
  const current = ended ? at : segments.findIndex((x) => x.state === 'now')
  const shown = entries.filter((e) => RARE.has(e.kind) || segIndexOf(ladder, e) === current).slice(-MAX_MARKS)
  const openEnded = current >= 0 && !ended && segments[current].fill >= 1
  const rankOf = new Map<number, number>()
  if (openEnded) {
    const inStage = shown.filter((e) => segIndexOf(ladder, e) === current && Number.isFinite(e.year))
    inStage.forEach((e, n) => rankOf.set(e.seq, RANK_FROM + (1 - RANK_FROM) * (inStage.length === 1 ? 1 : n / (inStage.length - 1))))
  }
  const unknownIn = new Map<number, number>()
  const unknownTotal = new Map<number, number>()
  for (const e of shown) {
    if (!Number.isFinite(e.year)) {
      unknownTotal.set(e.stage, (unknownTotal.get(e.stage) ?? 0) + 1)
    }
  }
  const marks: StripMark[] = []
  for (const e of shown) {
    const k = segIndexOf(ladder, e)
    if (k < 0) {
      continue
    }
    const span = spans[k]
    let u: number
    const ranked = rankOf.get(e.seq)
    if (ranked !== undefined) {
      u = e.kind === 'stage' ? 0 : ranked
    } else if (!Number.isFinite(e.year)) {
      const n = unknownIn.get(e.stage) ?? 0
      unknownIn.set(e.stage, n + 1)
      u = (n + 1) / ((unknownTotal.get(e.stage) ?? 1) + 1)
    } else if (Number.isFinite(span.from) && Number.isFinite(span.to) && span.to > span.from) {
      u = Math.min(1, Math.max(0, (e.year - span.from) / (span.to - span.from)))
    } else {
      u = e.kind === 'stage' || e.kind === 'found' ? 0 : 0.5
    }
    marks.push(markOf(e, (offsets[k] + u * segments[k].weight / total)))
  }
  spread(marks)
  const nowSeg = segments.findIndex((s) => s.state === 'now')
  const now = nowSeg < 0 ? 1 : offsets[nowSeg] + segments[nowSeg].fill * segments[nowSeg].weight / total
  const samples = d.timeline.starsOf(civ)
  const inCurrent = new Set(shown.filter((e) => segIndexOf(ladder, e) === current).map((e) => e.seq))
  const area = current < 0 ? null : areaOf(samples, ladder[current].stage, {
    left: offsets[current],
    right: offsets[current] + segments[current].weight / total,
    from: spans[current].from,
    to: spans[current].to,
    now: ended ? offsets[current] + segments[current].weight / total : now,
    anchors: openEnded ? marks.filter((m) => inCurrent.has(m.key)).map((m) => ({ seq: m.key, left: m.left })) : null,
  })
  const look = ended ? { text: 'Ended', icon: 'ended' as CivIcon } : (STAGE_LOOK[stage] ?? { text: '', icon: 'rising' as CivIcon })
  return {
    civ,
    name: civName(d.seed, civ),
    hue,
    emblem: emblemUrl(d.seed, civ, hue, d.patternOf?.(civ), true),
    ended,
    stageIcon: iconUrl(look.icon, ended),
    stageText: look.text,
    segments,
    marks,
    now,
    area,
    count: ended ? null : countOf(samples),
    heirs: ended ? heirsOf(d, civ) : [],
    from: d.from === undefined || d.from < 0 ? null : { civ: d.from, emblem: emblemUrl(d.seed, d.from, d.hueOf(d.from, true)), tip: `Was watching the ${civName(d.seed, d.from)}, who broke apart` },
    axis: segments.map((s, k) => ({ stage: s.stage, left: offsets[k], right: offsets[k] + s.weight / total, from: spans[k].from, to: spans[k].to })),
  }
}

/* A civ that shattered: its breakaways founded as it ended (born in its last year or after), biggest first. */
export function heirIdsOf(book: CivBook, civ: number): number[] {
  const end = book.epitaphs.get(civ)?.ended
  if (end === undefined) {
    return []
  }
  return [...book.civs.values()].filter((info) => info.parent === civ && info.born >= end - 1).sort((a, b) => b.lights - a.lights || a.id - b.id).map((info) => info.id)
}

function heirsOf(d: StripDeps, civ: number): StripHeir[] {
  return heirIdsOf(d.book, civ).map((id) => {
    const hue = d.hueOf(id, false)
    const stars = Math.max(1, d.book.civs.get(id)?.lights ?? 0)
    return { civ: id, emblem: emblemUrl(d.seed, id, hue, d.patternOf?.(id)), tip: `Watch the ${civName(d.seed, id)} (${stars} ${stars === 1 ? 'star' : 'stars'})` }
  })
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

function segIndexOf(ladder: typeof LADDER, e: TimelineEntry): number {
  const k = ladder.findIndex((s) => s.stage === e.stage)
  if (k >= 0) {
    return k
  }
  return e.kind === 'ended' ? ladder.length - 1 : e.stage === STAGE.ended ? ladder.length - 1 : -1
}

function markOf(e: TimelineEntry, left: number): StripMark {
  return { key: e.seq, kind: e.kind, year: e.year, rare: RARE.has(e.kind), icon: iconUrl(e.icon, e.dim), tip: e.tip, count: e.count, left, heard: e.heard, place: e.place, ask: e.kind === 'ask', open: e.kind === 'tpOpen' }
}

/* Keeps pictograms at least MIN_GAP apart, in order, inside the track. */
function spread(marks: StripMark[]): void {
  marks.sort((a, b) => a.left - b.left || a.key - b.key)
  for (let i = 1; i < marks.length; i++) {
    marks[i].left = Math.max(marks[i].left, marks[i - 1].left + MIN_GAP)
  }
  const n = marks.length
  for (let i = n - 1; i >= 0; i--) {
    marks[i].left = Math.min(marks[i].left, 1 - (n - 1 - i) * MIN_GAP)
    marks[i].left = Math.max(0, marks[i].left)
  }
}
