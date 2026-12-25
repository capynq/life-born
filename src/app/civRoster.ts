import type { SimEvent } from '../engine/events'
import { CIV_FLAG } from '../features/civs/frame'
import { civName } from '../names/civNames'
import { STAGE, TP } from '../systems/civ/config'
import { PATTERN } from '../systems/civ/patterns'
import type { CivIcon } from '../ui/civIcons'
import { PEOPLE_STATE } from '../ui/people/peopleText'
import { capitalise, lowerFirst } from '../ui/sentence'
import type { CivBook, CivInfo } from './civBook'
import { railStars } from './civShare'
import { dangerOf } from './people/view/peopleDanger'
import { endOf } from './people/view/peopleEnd'
import { foeOf } from './people/view/peopleState'

/* The roster of civilisations (LB-124 roster B), page side: one row per civ, biggest first, ended ones after; a short history of each civ's star count; a status per row; and the news line. Everything comes from diffing the civ rows between reads (a new id, a stage, the contact and brink bits of the turning-point mask, the pattern, an id gone to the epitaphs) and from the civ events the page already gets (who a contact met, a pattern or brink that started and ended inside one frame). A status or a piece of news holds for a few wall seconds, since at the cosmic clock a war or a brink lasts less than a frame. The first read after load only primes. */

export type CivStatus = 'new' | 'heir' | 'golden' | 'boom' | 'trade' | 'war' | 'brink' | 'near' | 'dusk' | 'dark' | 'famine' | 'plague' | 'uprising' | 'overreach' | 'pullback' | 'bust' | 'shortage' | 'recover' | 'breakaway' | 'stagnation' | 'home' | 'ended' | 'none'

/* The picture and tone of a state are those of the people's card (peopleText.ts): amber for trouble, red for an end that is near or being decided. */
export const STATUS_LOOK: Record<CivStatus, { text: string; icon: CivIcon | null; trouble: boolean; tone: 'gold' | 'warn' | 'bad' | 'calm' | 'new' }> = {
  new: { text: 'New', icon: 'rising', trouble: false, tone: 'new' },
  heir: { text: 'Broke away', icon: PEOPLE_STATE.stars.icon, trouble: false, tone: 'new' },
  golden: { text: 'Golden age', icon: PEOPLE_STATE.golden.icon, trouble: false, tone: 'gold' },
  boom: { text: 'Boom', icon: PEOPLE_STATE.boom.icon, trouble: false, tone: 'gold' },
  trade: { text: 'Trade boom', icon: PEOPLE_STATE.trade.icon, trouble: false, tone: 'gold' },
  war: { text: 'At war', icon: PEOPLE_STATE.war.icon, trouble: true, tone: 'warn' },
  brink: { text: 'At the brink', icon: 'brink', trouble: true, tone: 'bad' },
  near: { text: PEOPLE_STATE.near.title, icon: PEOPLE_STATE.near.icon, trouble: true, tone: 'bad' },
  dusk: { text: 'Twilight', icon: PEOPLE_STATE.dusk.icon, trouble: true, tone: 'warn' },
  dark: { text: 'Dark age', icon: PEOPLE_STATE.dark.icon, trouble: true, tone: 'warn' },
  famine: { text: 'Famine', icon: PEOPLE_STATE.famine.icon, trouble: true, tone: 'warn' },
  plague: { text: 'Plague', icon: PEOPLE_STATE.plague.icon, trouble: true, tone: 'warn' },
  uprising: { text: 'Uprising', icon: PEOPLE_STATE.uprising.icon, trouble: true, tone: 'warn' },
  overreach: { text: 'Overreach', icon: PEOPLE_STATE.overreach.icon, trouble: true, tone: 'warn' },
  pullback: { text: 'Pulling back', icon: PEOPLE_STATE.pullback.icon, trouble: true, tone: 'warn' },
  bust: { text: 'Boom broken', icon: PEOPLE_STATE.bust.icon, trouble: true, tone: 'warn' },
  shortage: { text: 'Shortages', icon: PEOPLE_STATE.shortage.icon, trouble: true, tone: 'warn' },
  recover: { text: 'Recovering', icon: PEOPLE_STATE.recover.icon, trouble: false, tone: 'calm' },
  breakaway: { text: 'Losing their own', icon: PEOPLE_STATE.breakaway.icon, trouble: false, tone: 'warn' },
  stagnation: { text: 'Stagnation', icon: PEOPLE_STATE.still.icon, trouble: false, tone: 'calm' },
  home: { text: 'Stayed home', icon: PEOPLE_STATE.home.icon, trouble: false, tone: 'calm' },
  ended: { text: 'Ended', icon: 'ended', trouble: false, tone: 'calm' },
  none: { text: '', icon: null, trouble: false, tone: 'calm' },
}

export const STAGE_LOOK: Record<number, { text: string; icon: CivIcon }> = {
  [STAGE.rising]: { text: 'Minds are rising', icon: 'rising' },
  [STAGE.settled]: { text: 'Farms and villages', icon: 'farms' },
  [STAGE.worldwide]: { text: 'Cities cover the world', icon: 'cities' },
  [STAGE.spacefaring]: { text: 'In space', icon: 'space' },
  [STAGE.starfaring]: { text: 'Among the stars', icon: 'stars' },
  [STAGE.inward]: { text: 'Stayed home', icon: 'home' },
  [STAGE.ended]: { text: 'Ended', icon: 'ended' },
}

export const PATTERN_STATUS: Partial<Record<number, CivStatus>> = {
  [PATTERN.famine]: 'famine',
  [PATTERN.plague]: 'plague',
  [PATTERN.war]: 'war',
  [PATTERN.civilWar]: 'war',
  [PATTERN.uprising]: 'uprising',
  [PATTERN.inwardUprising]: 'uprising',
  [PATTERN.homeGolden]: 'golden',
  [PATTERN.golden]: 'golden',
  [PATTERN.homeBoom]: 'boom',
  [PATTERN.boom]: 'boom',
  [PATTERN.tradeBoom]: 'trade',
  [PATTERN.homeStagnation]: 'stagnation',
  [PATTERN.stagnation]: 'stagnation',
  [PATTERN.homeDark]: 'dark',
  [PATTERN.darkAge]: 'dark',
  [PATTERN.overreach]: 'overreach',
  [PATTERN.breakaway]: 'breakaway',
}

/* The second phase of a pattern: what comes after it. */
const AFTER_STATUS: Partial<Record<number, CivStatus>> = {
  [PATTERN.homeBoom]: 'bust',
  [PATTERN.overreach]: 'pullback',
  [PATTERN.tradeBoom]: 'shortage',
  [PATTERN.darkAge]: 'recover',
}

/* What the row of a people says of now: its pattern in the phase it is in, or a war with another people where nothing worse goes on. */
function rowStatus(info: CivInfo): CivStatus | undefined {
  const status = ((info.flags & CIV_FLAG.after) !== 0 ? AFTER_STATUS[info.pattern] : undefined) ?? PATTERN_STATUS[info.pattern]
  return foeOf(info) >= 0 && (status === undefined || STATUS_LOOK[status].tone !== 'warn') ? 'war' : status
}

export interface RosterRow {
  civ: number
  name: string
  stage: number
  stars: number
  peak: number
  status: CivStatus
  /* The status is new, or an end the player may still see to: only then the row wears its sign. */
  sign: boolean
  ended: boolean
  history: readonly number[]
  /* Bumps when the history or the status changes, so the view redraws only then. */
  rev: number
}

export interface CivNews {
  civ: number
  title: string
  text: string
  icon: CivIcon
  at: number
  rank: number
}

const HOLD_S = 9
const NEW_S = 12
const HISTORY = 48
const SAMPLE_EVERY_S = 1
const NEWS_S = 5
const NEWS_QUEUE = 4
const ENDED_ROWS = 4
const CONTACT_BIT = 1 << TP.contact
const BRINK_BIT = 1 << TP.brink
const BRINK_OPEN_BIT = 1 << (TP.brink + 8)

interface Track {
  history: number[]
  status: CivStatus
  until: number
  rev: number
  stage: number
  pattern: number
  foe: number
  tp: number
  ended: boolean
  endedAt: number
  peak: number
}

export class CivRoster {
  private readonly tracks = new Map<number, Track>()
  private readonly queue: CivNews[] = []
  private primed = false
  private rev = -1
  private sampleAt = 0
  private shownAt = Number.NEGATIVE_INFINITY
  private lastYear = Number.NaN
  news: CivNews | null = null
  /* Bumps when the order or any row changed. */
  version = 0

  constructor(private readonly seed: number) {}

  private name(civ: number): string {
    return `the ${civName(this.seed, civ)}`
  }

  private track(civ: number, info: CivInfo | undefined): Track {
    let t = this.tracks.get(civ)
    if (t === undefined) {
      t = { history: [], status: 'none', until: 0, rev: 0, stage: info?.stage ?? 0, pattern: info?.pattern ?? -1, foe: info === undefined ? -1 : foeOf(info), tp: info?.tpMask ?? 0, ended: false, endedAt: 0, peak: info?.peak ?? 0 }
      this.tracks.set(civ, t)
    }
    return t
  }

  private hold(civ: number, status: CivStatus, at: number, seconds = HOLD_S): void {
    const t = this.tracks.get(civ)
    const acute = (s: CivStatus): boolean => s === 'brink' || s === 'war'
    if (t !== undefined && !t.ended && !(at < t.until && acute(t.status) && !acute(status))) {
      t.status = status
      t.until = at + seconds
      t.rev++
      this.version++
    }
  }

  private tell(civ: number, title: string, text: string, icon: CivIcon, at: number, rank: number): void {
    if (!this.primed) {
      return
    }
    this.queue.push({ civ, title, text, icon, at, rank })
    if (this.queue.length > NEWS_QUEUE) {
      let low = 0
      for (let k = 1; k < this.queue.length; k++) {
        if (this.queue[k].rank < this.queue[low].rank) {
          low = k
        }
      }
      this.queue.splice(low, 1)
    }
  }

  observe(book: CivBook, at: number, worldYear: number): void {
    if (book.rev !== this.rev) {
      this.rev = book.rev
      this.diff(book, at)
      this.primed = true
    }
    if (at >= this.sampleAt) {
      this.sampleAt = at + SAMPLE_EVERY_S
      this.sample(book, worldYear)
    }
    this.stepNews(at)
  }

  private diff(book: CivBook, at: number): void {
    for (const info of book.civs.values()) {
      const known = this.tracks.has(info.id)
      const t = this.track(info.id, info)
      t.peak = Math.max(t.peak, info.peak, info.lights)
      if (!known) {
        t.history.push(railStars(info.lights))
        this.version++
        if (!this.primed) {
          continue
        }
        if (info.parent >= 0) {
          this.hold(info.id, 'heir', at, NEW_S)
          this.tell(info.id, 'A breakaway', `${capitalise(this.name(info.id))} split from ${this.name(info.parent)}`, 'uprising', at, 3)
        } else {
          this.hold(info.id, 'new', at, NEW_S)
          this.tell(info.id, 'A new civilisation', `Minds have risen: ${this.name(info.id)}`, 'rising', at, 3)
        }
        continue
      }
      if (info.stage !== t.stage) {
        const look = STAGE_LOOK[info.stage]
        if (look !== undefined && info.stage !== STAGE.ended) {
          this.tell(info.id, look.text, `${capitalise(this.name(info.id))} · ${look.text.toLowerCase()}`, look.icon, at, 2)
        }
        t.stage = info.stage
        t.rev++
        this.version++
      }
      if ((info.tpMask & CONTACT_BIT) !== 0 && (t.tp & CONTACT_BIT) === 0) {
        this.tell(info.id, 'Contact', `${capitalise(this.name(info.id))} meet another civilisation`, 'contact', at, 2)
      }
      if ((info.tpMask & BRINK_BIT) !== 0 && (t.tp & BRINK_BIT) === 0) {
        this.hold(info.id, 'brink', at)
        this.tell(info.id, 'At the brink', `${capitalise(this.name(info.id))} face the brink`, 'brink', at, 2)
      }
      t.tp = info.tpMask
      if (info.pattern !== t.pattern) {
        this.notePattern(info.id, info.pattern, at)
        t.pattern = info.pattern
      }
      this.noteFoe(book, info, t, at)
    }
    for (const [civ, t] of this.tracks) {
      if (!t.ended && !book.civs.has(civ)) {
        t.ended = true
        t.endedAt = at
        t.status = 'ended'
        t.rev++
        this.version++
        const epitaph = book.epitaphs.get(civ)
        const end = endOf(book, civ, (id) => civName(this.seed, id))
        const joined = (epitaph?.joined ?? -1) >= 0
        this.tell(civ, joined ? 'A union' : 'Ended', `${capitalise(this.name(civ))} · ${end === null ? 'they are gone' : lowerFirst(end.title)}`, joined ? 'union' : 'ended', at, 3)
        if (epitaph !== undefined) {
          t.peak = Math.max(t.peak, epitaph.peak)
        }
      }
    }
    this.trimEnded()
  }

  /* A war between two peoples, told once for both. */
  private noteFoe(book: CivBook, info: CivInfo, t: Track, at: number): void {
    const foe = foeOf(info)
    if (foe === t.foe) {
      return
    }
    t.foe = foe
    if (foe < 0) {
      return
    }
    if (rowStatus(info) === 'war') {
      this.hold(info.id, 'war', at)
    }
    if (book.civs.get(foe)?.foe !== info.id || info.id < foe) {
      this.tell(info.id, 'At war', `${capitalise(this.name(info.id))} and ${this.name(foe)} fight for their stars`, 'war', at, 2)
    }
  }

  private notePattern(civ: number, pattern: number, at: number): void {
    const status = PATTERN_STATUS[pattern]
    if (status === 'golden') {
      this.hold(civ, status, at)
      this.tell(civ, 'Golden age', `${capitalise(this.name(civ))} enter a golden age`, 'golden', at, 1)
    } else if (status === 'war') {
      this.hold(civ, status, at)
      this.tell(civ, 'At war', pattern === PATTERN.civilWar ? `${capitalise(this.name(civ))} fall into civil war` : `War on the home world of ${this.name(civ)}`, 'war', at, 1)
    } else if (status !== undefined && STATUS_LOOK[status].trouble) {
      this.hold(civ, status, at)
    }
  }

  noteEvent(event: SimEvent, at: number): void {
    if (!this.primed) {
      return
    }
    if (event.type === 'civContact') {
      this.tell(event.civ, 'Contact', `${capitalise(this.name(event.civ))} meet ${this.name(event.other)}`, 'contact', at, 2)
      this.dropTold(event.civ, 'Contact', at)
    } else if (event.type === 'civPattern' && event.phase === 'start') {
      this.notePattern(event.civ, event.pattern, at)
    } else if (event.type === 'civTurn' && event.tp === TP.brink && event.option < 0) {
      this.hold(event.civ, 'brink', at)
    }
  }

  /* A contact told from the event replaces the plainer one the mask diff may tell in the same read. */
  private dropTold(civ: number, title: string, at: number): void {
    const generic = this.queue.findIndex((n) => n.civ === civ && n.title === title && n.at === at && n.text.endsWith('another civilisation'))
    if (generic >= 0) {
      this.queue.splice(generic, 1)
    }
  }

  private sample(book: CivBook, worldYear: number): void {
    if (worldYear === this.lastYear) {
      return
    }
    this.lastYear = worldYear
    for (const info of book.civs.values()) {
      const t = this.track(info.id, info)
      const h = t.history
      h.push(info.lights)
      if (h.length > HISTORY) {
        h.shift()
      }
      t.rev++
    }
    this.version++
  }

  private trimEnded(): void {
    const ended = [...this.tracks.entries()].filter(([, t]) => t.ended).sort((a, b) => b[1].endedAt - a[1].endedAt)
    for (const [civ] of ended.slice(ENDED_ROWS)) {
      this.tracks.delete(civ)
    }
  }

  private stepNews(at: number): void {
    if (this.news !== null && at - this.shownAt < NEWS_S) {
      return
    }
    this.news = null
    while (this.queue.length > 0) {
      const next = this.queue.shift()
      if (next !== undefined && at - next.at < 2 * NEWS_S) {
        this.news = next
        this.shownAt = at
        this.version++
        return
      }
    }
  }

  /* What the rail says of a people: an end in sight goes before all else, as on its card. */
  statusOf(civ: number, info: CivInfo | undefined, at: number): CivStatus {
    const now = this.happening(civ, info, at)
    const danger = info === undefined || now === 'ended' || now === 'brink' ? null : dangerOf(info)
    return danger ?? now
  }

  /* Whether a row wears the sign of its status: an end in sight or an open brink, or what began a few seconds ago. What goes on for long, and stars held too thin, which comes and goes with every big people, is told when the row is pointed at; a warning that is always there is not read. */
  private signed(civ: number, status: CivStatus, at: number): boolean {
    return status === 'near' || status === 'dusk' || status === 'brink' || (status !== 'none' && status !== 'overreach' && at < (this.tracks.get(civ)?.until ?? 0))
  }

  /* What goes on among them right now, whatever their end. */
  happening(civ: number, info: CivInfo | undefined, at: number): CivStatus {
    const t = this.tracks.get(civ)
    if (t?.ended === true || info === undefined) {
      return 'ended'
    }
    if ((info.tpMask & BRINK_OPEN_BIT) !== 0) {
      return 'brink'
    }
    if (t !== undefined && at < t.until) {
      return t.status
    }
    const now = rowStatus(info)
    if (now !== undefined) {
      return now
    }
    return info.stage === STAGE.inward ? 'home' : 'none'
  }

  /* One civ's star-count history for the card's growth line, or null before the roster has seen it. */
  historyOf(civ: number): { values: readonly number[]; peak: number; rev: number } | null {
    const t = this.tracks.get(civ)
    return t === undefined ? null : { values: t.history, peak: t.peak, rev: t.rev }
  }

  /* Live civs biggest first, then the last few ended, newest ending first. */
  rows(book: CivBook, at: number): RosterRow[] {
    const out: RosterRow[] = []
    for (const info of book.civs.values()) {
      const t = this.track(info.id, info)
      const status = this.statusOf(info.id, info, at)
      out.push({ civ: info.id, name: civName(this.seed, info.id), stage: info.stage, stars: railStars(info.lights), peak: Math.max(t.peak, info.lights), status, sign: this.signed(info.id, status, at), ended: false, history: t.history, rev: t.rev })
    }
    out.sort((a, b) => b.stars - a.stars || a.civ - b.civ)
    const ended = [...this.tracks.entries()].filter(([, t]) => t.ended).sort((a, b) => b[1].endedAt - a[1].endedAt)
    for (const [civ, t] of ended) {
      out.push({ civ, name: civName(this.seed, civ), stage: STAGE.ended, stars: 0, peak: t.peak, status: 'ended', sign: false, ended: true, history: t.history, rev: t.rev })
    }
    return out
  }

  troubled(book: CivBook, at: number): number {
    let n = 0
    for (const info of book.civs.values()) {
      if (STATUS_LOOK[this.statusOf(info.id, info, at)].trouble) {
        n++
      }
    }
    return n
  }
}
