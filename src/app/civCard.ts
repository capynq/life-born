import { civWord } from '../names/civNames'
import { CIV_FLAG } from '../features/civs/frame'
import { LIGHT_FLAG, OPTION, STAGE, TP, TP_COUNT } from '../systems/civ/config'
import { ladderWord } from '../ui/cardLadder'
import { iconUrl, type CivIcon } from '../ui/civIcons'
import type { CivRelation, CivStep, CivTabView, CivTurnRow } from '../ui/civTab'
import { endLine, TP_TITLE } from '../ui/civText'
import { formatYears, formatYearsShort } from '../ui/timeScale'
import type { GalaxyShare } from './civShare'
import type { CivBook, CivInfo, Epitaph } from './civBook'
import type { CivChronicle } from './civChronicle'
import { STAGE_LOOK, STATUS_LOOK, type CivStatus } from './civRoster'
import { capitalise } from '../ui/sentence'
import type { OpenAsk } from './civWatch'

/* The Civilisation tab's facts (LB-124 card): which civ a selected world or star belongs to and in what role, and everything the tab draws, from the page's civ book (the frame's civ rows and lights), the roster's state and star history, the turning points heard this session and the open asks. Cohesion and prosperity are the frame's K and P; tension is not shipped, so it has no gauge. */

export type CivRole = 'seat' | 'home' | 'lost' | 'colony' | 'capitalStar' | 'homeStar' | 'settled' | 'ended'

export interface CivPlace {
  civ: number
  role: CivRole
  share: number
}

export interface CivCardDeps {
  seed: number
  book: CivBook
  chronicle: CivChronicle
  worldYear: number
  asks: readonly OpenAsk[]
  statusOf(civ: number, info: CivInfo | undefined): CivStatus
  historyOf(civ: number): { values: readonly number[]; peak: number; rev: number } | null
  hueOf(civ: number, ended: boolean): string
  /* A civ's shield; `large` the one its tab's head shows. */
  emblemOf(civ: number, ended: boolean, large?: boolean): string
  stageIconOf(civ: number, stage: number): CivIcon
}

const LADDER: readonly { stage: number; icon: CivIcon; tip: string }[] = [
  { stage: STAGE.rising, icon: 'rising', tip: 'Minds are rising: the first people, with fire and tools' },
  { stage: STAGE.settled, icon: 'farms', tip: 'Farms and villages: they settle and grow food' },
  { stage: STAGE.worldwide, icon: 'cities', tip: 'Cities cover the world: industry and nations' },
  { stage: STAGE.spacefaring, icon: 'space', tip: 'In space: they leave the ground for orbit' },
  { stage: STAGE.starfaring, icon: 'stars', tip: 'Among the stars: they settle other stars' },
]
const HOME_STEP = { stage: STAGE.inward, icon: 'home' as CivIcon, tip: 'Stayed home: they chose to keep to their own world' }

export const TP_ICON: Readonly<Record<number, CivIcon>> = {
  [TP.filter]: 'filter',
  [TP.leap]: 'space',
  [TP.contact]: 'contact',
  [TP.crisis]: 'crisis',
  [TP.shortage]: 'famine',
  [TP.brink]: 'brink',
}

const ANSWER: Readonly<Record<number, Readonly<Record<number, string>>>> = {
  [TP.filter]: { [OPTION.restraint]: 'held back', [OPTION.race]: 'raced ahead' },
  [TP.leap]: { [OPTION.go]: 'went to the stars', [OPTION.stay]: 'stayed home' },
  [TP.contact]: { [OPTION.trade]: 'trade', [OPTION.border]: 'a border', [OPTION.union]: 'union' },
  [TP.crisis]: { [OPTION.shelter]: 'held on', [OPTION.flee]: 'moved on' },
  [TP.shortage]: { [OPTION.tradeHarder]: 'traded harder', [OPTION.seekRich]: 'sought rich stars', [OPTION.take]: 'took by force' },
  [TP.brink]: { [OPTION.endure]: 'endured', [OPTION.ascend]: 'ascended', [OPTION.scatter]: 'scattered', [OPTION.fall]: 'fell', [OPTION.brinkFlee]: 'fled their world' },
}

const STATUS_TIP: Partial<Record<CivStatus, string>> = {
  golden: 'A golden age: rich and united',
  boom: 'A boom: they grow fast',
  trade: 'A trade boom along their routes',
  war: 'At war: their worlds burn',
  brink: 'At the brink: they may fall',
  dark: 'A dark age: poor and shrinking',
  famine: 'A famine: food runs short',
  plague: 'A plague spreads',
  uprising: 'An uprising against their rulers',
  overreach: 'Overreach: more stars than they can hold together',
  breakaway: 'A breakaway: a new people split off',
  stagnation: 'Stagnation: nothing moves',
  new: 'New: they have only just begun',
  ended: 'They are gone',
}

const MAX_TURNS = 4
const MAX_RELATIONS = 4
const LINKS = 4
const PERCENT = 100
const tpTitle = (tp: number): string => TP_TITLE[tp] ?? 'A turning point'
const when = (year: number): string => formatYearsShort(Math.max(0, year))

function lightRow(book: CivBook, test: (r: number) => boolean): number {
  for (let r = 0; r < book.count; r++) {
    if (!book.isMark(r) && test(r)) {
      return r
    }
  }
  return -1
}

/* The living people on a world now, or -1: the one seated there, else the one whose settled light names it. */
export function dwellersOf(book: CivBook, hostId: number, planet: number): number {
  for (const info of book.civs.values()) {
    if (info.seatHost === hostId && info.seatSlot === planet) {
      return info.id
    }
  }
  const row = lightRow(book, (r) => book.host[r] === hostId && book.colony[r] === planet && book.civs.has(book.civ[r]))
  return row >= 0 ? book.civ[row] : -1
}

/* Which civ a world (planet index) or a star (null) belongs to, and how: the seat first, so the rail's and J's jump always lands on a card with the tab. */
export function civPlaceOf(book: CivBook, sysId: number, hostId: number, planet: number | null): CivPlace | null {
  for (const info of book.civs.values()) {
    if (planet !== null && info.seatHost === hostId && info.seatSlot === planet) {
      return { civ: info.id, role: 'seat', share: 1 }
    }
  }
  /* A world someone lives on is no longer told as lost, nor as the first home of a people gone from it. */
  const dweller = planet === null ? -1 : dwellersOf(book, hostId, planet)
  for (const info of book.civs.values()) {
    if (dweller < 0 && planet !== null && info.lostHost === hostId && info.lostSlot === planet && info.lostAt >= 0) {
      return { civ: info.id, role: 'lost', share: 0 }
    }
    if ((dweller < 0 || dweller === info.id) && planet !== null && info.homeHost === hostId && info.slot === planet) {
      return { civ: info.id, role: 'home', share: 1 }
    }
  }
  const row = planet === null ? lightRow(book, (r) => book.sys[r] === sysId) : lightRow(book, (r) => book.host[r] === hostId && book.colony[r] === planet)
  if (row >= 0 && book.civs.has(book.civ[row])) {
    const role: CivRole = planet !== null ? 'colony' : (book.flags[row] & LIGHT_FLAG.capital) !== 0 ? 'capitalStar' : 'settled'
    return { civ: book.civ[row], role, share: book.share[row] }
  }
  if (planet === null) {
    for (const info of book.civs.values()) {
      if (info.seatHost === hostId || info.homeHost === hostId) {
        return { civ: info.id, role: 'homeStar', share: 1 }
      }
    }
  }
  let latest: Epitaph | null = null
  for (const e of book.epitaphs.values()) {
    const home = book.homeOf.get(e.id)
    if ((planet === null ? e.homeSys === sysId : home !== undefined && home.host === hostId && home.slot === planet) && (latest === null || e.ended >= latest.ended)) {
      latest = e
    }
  }
  return latest === null ? null : { civ: latest.id, role: 'ended', share: 0 }
}

function roleLine(d: CivCardDeps, place: CivPlace, info: CivInfo | undefined): string {
  switch (place.role) {
    case 'seat':
      return info !== undefined && (info.seatHost !== info.homeHost || info.seatSlot !== info.slot) ? 'Their capital world, after they moved' : 'Their home world and capital'
    case 'home':
      return info?.seatHost === -1 ? 'Their first home; they have no capital world now' : 'Their first home; the capital is elsewhere'
    case 'lost':
      return info === undefined || info.lostAt < 0 ? 'A world they lost' : `A world they lost ${formatYears(Math.max(0, d.worldYear - info.lostAt))} ago`
    case 'colony':
      return 'One of their colonies'
    case 'capitalStar':
      return 'Their capital star'
    case 'homeStar':
      return 'Their home star'
    case 'settled':
      return `A star they settled · ${Math.round(place.share * PERCENT)}% settled`
    default:
      return 'They once lived here'
  }
}

function ladderOf(info: CivInfo): CivStep[] {
  const steps = info.stage === STAGE.inward ? [...LADDER.slice(0, 4), HOME_STEP] : LADDER
  const at = steps.findIndex((s) => s.stage === info.stage)
  return steps.map((s, k) => ({ icon: iconUrl(s.icon, k > at), tip: s.tip + ladderWord(k < at ? 'on' : k === at ? 'now' : 'off'), state: k < at ? 'on' : k === at ? 'now' : 'off' }))
}

function holdsOf(book: CivBook, info: CivInfo): CivTabView['holds'] {
  let worlds = 0
  let probes = 0
  for (let r = 0; r < book.count; r++) {
    if (book.civ[r] !== info.id) {
      continue
    }
    if (book.isMark(r)) {
      probes++
    } else if (book.colony[r] >= 0) {
      worlds++
    }
  }
  const out: CivTabView['holds'] = []
  const stars = Math.max(1, info.lights)
  out.push({ icon: iconUrl('stars'), text: String(stars), tip: `Stars they hold: ${stars} now, ${Math.max(stars, info.peak)} at most` })
  out.push({ icon: iconUrl('home'), text: String(Math.max(1, worlds)), tip: `Worlds with their cities: ${Math.max(1, worlds)}` })
  if (probes > 0) {
    out.push({ icon: iconUrl('probe'), text: String(probes), tip: `Stars their probes have reached: ${probes}` })
  }
  return out
}

function metersOf(info: CivInfo): CivTabView['meters'] {
  return [
    { icon: iconUrl('crown'), label: 'Unity', value: info.K, lo: 'divided', hi: 'united', tip: `Unity ${Math.round(info.K * PERCENT)}%: how well they hold together. Low unity brings uprisings and breakaways` },
    { icon: iconUrl('boom'), label: 'Wealth', value: info.P, lo: 'poor', hi: 'rich', tip: `Wealth ${Math.round(info.P * PERCENT)}%: how well off their worlds are. Low wealth brings famine and dark ages` },
    { icon: iconUrl('cities'), label: 'Built up', value: info.cover, lo: 'wild', hi: 'covered', tip: `Built up ${Math.round(info.cover * PERCENT)}%: how much of their home world their farms and cities cover` },
  ]
}

function turnsOf(d: CivCardDeps, info: CivInfo): CivTurnRow[] {
  const known: { year: number; row: CivTurnRow }[] = []
  const heard = new Set<number>()
  for (const t of d.chronicle.turnsOf(info.id)) {
    heard.add(t.tp)
    const answer = ANSWER[t.tp]?.[t.option] ?? 'decided'
    const withOther = t.tp === TP.contact && t.other >= 0 ? `${answer} with ${civWord(d.seed, t.other)}` : answer
    known.push({ year: t.year, row: { icon: iconUrl(TP_ICON[t.tp] ?? 'brink'), when: when(t.year), text: `${tpTitle(t.tp)}: ${withOther}` } })
  }
  const status = d.statusOf(info.id, info)
  const look = STATUS_LOOK[status]
  if (info.pattern >= 0 && look.icon !== null && status !== 'home' && status !== 'none') {
    known.push({ year: info.patternStart, row: { icon: iconUrl(look.icon), when: when(info.patternStart), text: `${look.text} began` } })
  }
  if (info.stage !== STAGE.rising) {
    const stage = STAGE_LOOK[info.stage]
    known.push({ year: info.stageYear, row: { icon: iconUrl(stage?.icon ?? 'rising'), when: when(info.stageYear), text: stage?.text ?? '' } })
  }
  known.sort((a, b) => b.year - a.year)
  const unheard: CivTurnRow[] = []
  for (let tp = TP_COUNT - 1; tp >= 0; tp--) {
    if ((info.tpMask & (1 << tp)) !== 0 && !heard.has(tp)) {
      unheard.push({ icon: iconUrl(TP_ICON[tp] ?? 'brink'), when: '', text: (info.tpMask & (1 << (tp + 8))) !== 0 ? `${tpTitle(tp)}: deciding now` : tpTitle(tp) })
    }
  }
  const born: CivTurnRow = { icon: iconUrl(info.parent >= 0 ? 'uprising' : 'rising'), when: when(info.born), text: info.parent >= 0 ? `Broke away from ${civWord(d.seed, info.parent)}` : 'Minds rose' }
  return [...known.map((k) => k.row), ...unheard, born].slice(0, MAX_TURNS)
}

function relationsOf(d: CivCardDeps, info: CivInfo): CivRelation[] {
  const { book } = d
  const words = new Map<number, string>()
  for (const [other] of d.chronicle.metOf(info.id)) {
    words.set(other, 'Met')
  }
  for (const t of d.chronicle.turnsOf(info.id)) {
    if (t.tp === TP.contact && t.other >= 0) {
      words.set(t.other, capitalise(ANSWER[TP.contact][t.option] ?? 'met'))
    }
  }
  const civAt = new Map<number, number>()
  for (let r = 0; r < book.count; r++) {
    if (!book.isMark(r) && book.civ[r] !== info.id) {
      civAt.set(book.sys[r], book.civ[r])
    }
  }
  for (let r = 0; r < book.count; r++) {
    if (book.civ[r] !== info.id || book.isMark(r)) {
      continue
    }
    for (let k = 0; k < LINKS; k++) {
      const other = civAt.get(book.linkOf(r, k))
      if (other !== undefined && !words.has(other)) {
        words.set(other, 'Neighbours')
      }
    }
  }
  const out: CivRelation[] = []
  for (const [civ, word] of words) {
    const ended = !book.civs.has(civ)
    const hue = d.hueOf(civ, ended)
    out.push({ civ, name: capitalise(civWord(d.seed, civ)), hue, emblem: d.emblemOf(civ, ended), word: ended ? 'Gone' : word })
  }
  return out.slice(0, MAX_RELATIONS)
}

function endedView(d: CivCardDeps, place: CivPlace): CivTabView {
  const e = d.book.epitaphs.get(place.civ)
  const hue = d.hueOf(place.civ, true)
  const lines = [roleLine(d, place, undefined)]
  if (e !== undefined) {
    lines.push(capitalise(endLine(e.cause).toLowerCase()), `They lasted ${formatYears(Math.max(0, e.ended - e.born))} and held ${e.peak} ${e.peak === 1 ? 'star' : 'stars'} at most`)
  }
  return { civ: place.civ, name: capitalise(civWord(d.seed, place.civ)), hue, emblem: d.emblemOf(place.civ, true), crest: d.emblemOf(place.civ, true, true), ended: true, stage: { icon: iconUrl('ended', true), text: 'Ended', tip: 'This civilisation has ended' }, badge: null, ladder: [], holds: [], history: d.historyOf(place.civ), meters: [], lines, turns: e === undefined ? [] : [{ icon: iconUrl('ended', true), when: when(e.ended), text: 'Ended' }, { icon: iconUrl('rising', true), when: when(e.born), text: 'Minds rose' }], relations: [], ask: null }
}

export function civTabView(d: CivCardDeps, place: CivPlace): CivTabView {
  const info = d.book.civs.get(place.civ)
  if (info === undefined || place.role === 'ended') {
    return endedView(d, place)
  }
  const hue = d.hueOf(info.id, false)
  const status = d.statusOf(info.id, info)
  const look = STATUS_LOOK[status]
  const ice = (info.flags & CIV_FLAG.ice) !== 0 && info.stage <= STAGE.spacefaring
  const stage = STAGE_LOOK[info.stage]
  const lines = [roleLine(d, place, info), `A civilisation for ${formatYears(Math.max(0, d.worldYear - info.born))}`]
  if (ice) {
    lines.push('They live beneath the ice')
  }
  const ask = d.asks.find((a) => a.civ === info.id)
  return {
    civ: info.id,
    name: capitalise(civWord(d.seed, info.id)),
    hue,
    emblem: d.emblemOf(info.id, false),
    crest: d.emblemOf(info.id, false, true),
    ended: false,
    stage: { icon: iconUrl(d.stageIconOf(info.id, info.stage)), text: stage?.text ?? '', tip: ice ? 'Their stage, beneath the ice' : 'Their stage now' },
    badge: status === 'none' || status === 'home' || look.icon === null ? null : { icon: iconUrl(look.icon), text: look.text, tone: look.tone, tip: STATUS_TIP[status] ?? look.text },
    ladder: ladderOf(info),
    holds: holdsOf(d.book, info),
    history: d.historyOf(info.id),
    meters: metersOf(info),
    lines,
    turns: turnsOf(d, info),
    relations: relationsOf(d, info),
    ask: ask === undefined ? null : { key: `${ask.civ}:${ask.tp}`, icon: iconUrl(TP_ICON[ask.tp] ?? 'brink'), text: `A question waits: ${tpTitle(ask.tp).toLowerCase()}` },
  }
}

export const SAVE_TO_WATCH = 'Save it (B): if minds rise here, their turning points ask you'
const LIFE_HINT_RUNG = 5
const MINDS_RUNG = 7

/* A line for a place with no civ tab: a probe that passed a star, or the save hint on a world with complex life and no civ yet. */
export function civNoteOf(seed: number, book: CivBook, sysId: number, planet: number | null, rung: number, saved: boolean): string | undefined {
  if (planet === null) {
    for (let r = 0; r < book.count; r++) {
      if (book.sys[r] === sysId && book.isMark(r)) {
        return `A probe from ${civWord(seed, book.civ[r])} passed here`
      }
    }
    return undefined
  }
  if (!saved && rung >= LIFE_HINT_RUNG && rung <= MINDS_RUNG) {
    return SAVE_TO_WATCH
  }
  const held = lightRow(book, (r) => book.sys[r] === sysId)
  return held >= 0 && book.civs.has(book.civ[held]) ? `Its star belongs to ${civWord(seed, book.civ[held])}` : undefined
}

/* A galaxy card's one civ line: how many civilisations hold stars among its members (as its share bar shows them), and the one with the most there. Null when none does. */
export function galaxyCivLine(seed: number, share: GalaxyShare): string | null {
  let largest = -1
  let most = 0
  for (const c of share.civs) {
    if (c.here > most) {
      largest = c.civ
      most = c.here
    }
  }
  if (largest < 0) {
    return null
  }
  return share.civs.length === 1 ? `1 civilisation · ${civWord(seed, largest)}` : `${share.civs.length} civilisations · the largest: ${civWord(seed, largest)}`
}
