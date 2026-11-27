import type { SimEvent } from '../engine/events'
import { civName } from '../names/civNames'
import { OPTION, STAGE, TP, TP_COUNT } from '../systems/civ/config'
import type { CivIcon } from '../ui/civIcons'
import type { CivBook, CivInfo } from './civBook'
import { TP_ICON } from './civCard'
import { PATTERN_STATUS, STAGE_LOOK, STATUS_LOOK, type CivStatus } from './civRoster'

/* Every civ's history as the page heard it (LB-124 watch strip): one entry per turning point, pattern start and end, contact, breakaway, ask, colony won or lost, lost world and ending, with its year and the stage it fell in. It runs for every civ from page start (a few entries per civ per minute, capped), so a civ picked for watching mid-life already has a past. Colonies come from the book's light diff, not events, and a run of them folds into one entry with a count. A civ first seen in a frame row (after a reload) gets what the row carries: its birth, the start of its stage, its pattern, its turning points without a year, a lost world. */

export type TimelineKind = 'found' | 'stage' | 'patternStart' | 'patternEnd' | 'tpOpen' | 'tpDecide' | 'ask' | 'contact' | 'split' | 'settle' | 'lose' | 'probe' | 'lostWorld' | 'ended'

export type TimelinePlace = { sys: number } | { civ: number } | null

export interface TimelineEntry {
  seq: number
  kind: TimelineKind
  year: number
  stage: number
  icon: CivIcon
  dim: boolean
  tip: string
  place: TimelinePlace
  count: number
  heard: boolean
}

interface Track {
  stage: number
  stages: Map<number, number>
  entries: TimelineEntry[]
  lostAt: number
  rev: number
}

const MAX_ENTRIES = 48
const KEEP_KINDS: ReadonlySet<TimelineKind> = new Set(['found', 'stage', 'ended'])

const TP_NAME: Readonly<Record<number, string>> = {
  [TP.filter]: 'The filter',
  [TP.leap]: 'The leap',
  [TP.contact]: 'Contact',
  [TP.crisis]: 'A crisis',
  [TP.shortage]: 'Shortages',
  [TP.brink]: 'The brink',
}

const ANSWER: Readonly<Record<number, Readonly<Record<number, string>>>> = {
  [TP.filter]: { [OPTION.restraint]: 'Held back', [OPTION.race]: 'Raced ahead' },
  [TP.leap]: { [OPTION.go]: 'Went to the stars', [OPTION.stay]: 'Stayed home' },
  [TP.contact]: { [OPTION.trade]: 'Chose trade', [OPTION.border]: 'Drew a border', [OPTION.union]: 'Joined in union' },
  [TP.crisis]: { [OPTION.shelter]: 'Held on', [OPTION.flee]: 'Moved on' },
  [TP.shortage]: { [OPTION.tradeHarder]: 'Traded harder', [OPTION.seekRich]: 'Sought rich stars', [OPTION.take]: 'Took by force' },
  [TP.brink]: { [OPTION.endure]: 'Endured', [OPTION.ascend]: 'Ascended', [OPTION.scatter]: 'Scattered', [OPTION.fall]: 'Fell', [OPTION.brinkFlee]: 'Fled their world' },
}

const STATUS_NOUN: Partial<Record<CivStatus, string>> = {
  golden: 'Golden age',
  boom: 'Boom',
  trade: 'Trade boom',
  war: 'War',
  dark: 'Dark age',
  famine: 'Famine',
  plague: 'Plague',
  uprising: 'Uprising',
  overreach: 'Overreach',
  breakaway: 'Breakaway',
  stagnation: 'Stagnation',
}

export function tpName(tp: number): string {
  return TP_NAME[tp] ?? 'A turning point'
}

export function answerOf(tp: number, option: number): string {
  return ANSWER[tp]?.[option] ?? 'Decided'
}

export class CivTimeline {
  private readonly tracks = new Map<number, Track>()
  private seq = 0
  private primed = false

  constructor(private readonly seed: number) {}

  entriesOf(civ: number): readonly TimelineEntry[] {
    return this.tracks.get(civ)?.entries ?? EMPTY
  }

  /* Each stage's start year as heard (or as a row gave it), for the strip's segments. */
  stagesOf(civ: number): ReadonlyMap<number, number> {
    return this.tracks.get(civ)?.stages ?? EMPTY_STAGES
  }

  /* Bumps when the civ's entries change. */
  revOf(civ: number): number {
    return this.tracks.get(civ)?.rev ?? -1
  }

  private track(civ: number, stage: number): Track {
    let t = this.tracks.get(civ)
    if (t === undefined) {
      t = { stage, stages: new Map(), entries: [], lostAt: -1, rev: 0 }
      this.tracks.set(civ, t)
    }
    return t
  }

  private add(civ: number, kind: TimelineKind, year: number, icon: CivIcon, tip: string, place: TimelinePlace, opts: { dim?: boolean; heard?: boolean; stage?: number } = {}): void {
    const t = this.track(civ, opts.stage ?? STAGE.rising)
    t.entries.push({ seq: this.seq++, kind, year, stage: opts.stage ?? t.stage, icon, dim: opts.dim === true, tip, place, count: 1, heard: opts.heard !== false })
    if (t.entries.length > MAX_ENTRIES) {
      const drop = t.entries.findIndex((e) => !KEEP_KINDS.has(e.kind))
      t.entries.splice(drop < 0 ? 0 : drop, 1)
    }
    t.rev++
  }

  /* A colony won or lost, or a probe's mark: folds into the civ's last entry when that is the same kind in the same stage. */
  private fold(civ: number, kind: 'settle' | 'lose' | 'probe', year: number, sys: number): void {
    const t = this.track(civ, STAGE.starfaring)
    const last = t.entries[t.entries.length - 1]
    if (last !== undefined && last.kind === kind && last.stage === t.stage) {
      last.count++
      last.year = year
      last.place = { sys }
      last.tip = foldTip(kind, last.count)
      last.seq = this.seq++
      t.rev++
      return
    }
    this.add(civ, kind, year, kind === 'settle' ? 'stars' : kind === 'lose' ? 'dark' : 'probe', foldTip(kind, 1), { sys })
  }

  noteEvent(event: SimEvent): void {
    switch (event.type) {
      case 'civFounded': {
        const t = this.track(event.civ, event.parent >= 0 ? STAGE.starfaring : STAGE.rising)
        t.stages.set(t.stage, event.year)
        this.add(event.civ, 'found', event.year, event.parent >= 0 ? 'uprising' : 'rising', event.parent >= 0 ? `Broke from the ${civName(this.seed, event.parent)}` : 'Minds rose', { civ: event.civ })
        return
      }
      case 'civStage': {
        const t = this.track(event.civ, event.stage)
        t.stage = event.stage
        t.stages.set(event.stage, event.year)
        const look = STAGE_LOOK[event.stage]
        if (event.stage !== STAGE.ended && look !== undefined) {
          this.add(event.civ, 'stage', event.year, look.icon, look.text, { civ: event.civ })
        }
        return
      }
      case 'civPattern': {
        const status = PATTERN_STATUS[event.pattern]
        const icon = status === undefined ? null : STATUS_LOOK[status].icon
        if (event.phase === 'phase' || icon === null || status === undefined) {
          return
        }
        const noun = STATUS_NOUN[status] ?? STATUS_LOOK[status].text
        this.add(event.civ, event.phase === 'start' ? 'patternStart' : 'patternEnd', event.year, icon, event.phase === 'start' ? noun : `${noun} ends`, { civ: event.civ }, { dim: event.phase === 'end' })
        return
      }
      case 'civTurn':
        this.add(event.civ, event.option < 0 ? 'tpOpen' : 'tpDecide', event.year, TP_ICON[event.tp] ?? 'brink', event.option < 0 ? tpName(event.tp) : answerOf(event.tp, event.option), { civ: event.civ })
        return
      case 'civAsk':
        this.add(event.civ, 'ask', event.year, TP_ICON[event.tp] ?? 'brink', 'A question for you', { civ: event.civ })
        return
      case 'civContact':
        this.add(event.civ, 'contact', event.year, 'contact', `Met the ${civName(this.seed, event.other)}`, { civ: event.other })
        return
      case 'civSplit':
        this.add(event.civ, 'split', event.year, 'uprising', `The ${civName(this.seed, event.child)} broke away`, { civ: event.child })
        return
      case 'civEnded':
        this.add(event.civ, 'ended', event.year, 'ended', 'They ended', { civ: event.civ })
        return
      default:
        return
    }
  }

  /* After each book read: colonies won and lost, a lost world, endings not heard, and every civ first seen in a row. */
  observe(book: CivBook): void {
    for (const info of book.civs.values()) {
      const t = this.tracks.get(info.id)
      if (t === undefined) {
        this.fromRow(info)
        continue
      }
      if (info.lostAt >= 0 && info.lostAt !== t.lostAt) {
        this.add(info.id, 'lostWorld', info.lostAt, 'crisis', 'Lost a world', { civ: info.id })
      }
      t.lostAt = info.lostAt
    }
    if (this.primed) {
      for (const change of book.added) {
        this.fold(change.civ, change.mark ? 'probe' : 'settle', book.worldYear, change.sys)
      }
      for (const change of book.removed) {
        if (!change.mark && book.civs.has(change.civ)) {
          this.fold(change.civ, 'lose', book.worldYear, change.sys)
        }
      }
    }
    for (const [civ, e] of book.epitaphs) {
      const t = this.tracks.get(civ)
      if (t !== undefined && !t.entries.some((x) => x.kind === 'ended')) {
        this.add(civ, 'ended', e.ended, 'ended', 'They ended', { sys: e.homeSys }, { heard: false })
      }
    }
    this.primed = true
  }

  /* A civ the page meets first in a row (after a reload; a civ founded while the page runs is heard first), rebuilt from the row. */
  private fromRow(info: CivInfo): void {
    const t = this.track(info.id, info.stage)
    t.stage = info.stage
    t.lostAt = info.lostAt
    const first = info.parent >= 0 ? STAGE.starfaring : STAGE.rising
    t.stages.set(first, info.born)
    this.add(info.id, 'found', info.born, info.parent >= 0 ? 'uprising' : 'rising', info.parent >= 0 ? `Broke from the ${civName(this.seed, info.parent)}` : 'Minds rose', { civ: info.id }, { heard: false, stage: first })
    if (info.stage !== first) {
      t.stages.set(info.stage, info.stageYear)
      const look = STAGE_LOOK[info.stage]
      if (look !== undefined) {
        this.add(info.id, 'stage', info.stageYear, look.icon, look.text, { civ: info.id }, { heard: false, stage: info.stage })
      }
    }
    for (let tp = 0; tp < TP_COUNT; tp++) {
      if ((info.tpMask & (1 << tp)) !== 0) {
        this.add(info.id, 'tpDecide', Number.NaN, TP_ICON[tp] ?? 'brink', tpName(tp), { civ: info.id }, { heard: false, stage: stageOfTp(tp, info.stage) })
      }
    }
    const status = PATTERN_STATUS[info.pattern]
    const icon = status === undefined ? null : STATUS_LOOK[status].icon
    if (status !== undefined && icon !== null) {
      this.add(info.id, 'patternStart', info.patternStart, icon, STATUS_NOUN[status] ?? STATUS_LOOK[status].text, { civ: info.id }, { heard: false, stage: info.stage })
    }
    if (info.lostAt >= 0) {
      this.add(info.id, 'lostWorld', info.lostAt, 'crisis', 'Lost a world', { civ: info.id }, { heard: false, stage: info.stage })
    }
  }
}

function foldTip(kind: 'settle' | 'lose' | 'probe', n: number): string {
  if (kind === 'settle') {
    return n === 1 ? 'A new star' : `${n} new stars`
  }
  if (kind === 'lose') {
    return n === 1 ? 'A star lost' : `${n} stars lost`
  }
  return n === 1 ? 'A probe arrived' : `${n} probes arrived`
}

/* Where a turning point heard only as a bit belongs: the filter in the city age, the leap in the space age, the rest among the stars (or at home for a civ that stayed). */
function stageOfTp(tp: number, stage: number): number {
  if (tp === TP.filter) {
    return STAGE.worldwide
  }
  if (tp === TP.leap) {
    return STAGE.spacefaring
  }
  return stage === STAGE.inward ? STAGE.inward : STAGE.starfaring
}

const EMPTY: readonly TimelineEntry[] = []
const EMPTY_STAGES: ReadonlyMap<number, number> = new Map()
