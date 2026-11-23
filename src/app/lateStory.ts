import type { FrameData } from '../worker/protocol'
import type { FeedRecord } from '../worker/feed'
import { BIRTH_WINDOW_S, HALF_DEAD_MIN_BORN, LATE_RANK, LateEras, type LateChange, type LateStoryState } from '../ui/lateEras'
import { LateBeats, type BeatEvent, type BeatGalaxy } from '../ui/lateBeats'
import { say } from '../ui/messages'
import { noSubject, type FeedDraft, type PinKey } from '../ui/feedTypes'
import type { TitleBeat } from '../ui/titleCard'
import { ERA_TITLES } from '../ui/eras'
import type { ToastSink } from '../ui/toastPolicy'
import { formatYearsShort, yearsOf } from '../ui/timeScale'
import { ageFactor, ageTint, approach, STAR_TAU_S, totalStarLight } from '../render/starlight'
import type { Rgb } from './finaleTiming'

export interface LateLog {
  push(draft: FeedDraft): unknown
}

export interface LateCards {
  request(beat: TitleBeat, at: number, urgent?: boolean): void
}

export interface LateDeps {
  log: LateLog
  toasts: ToastSink
  cards: LateCards
  restored?: LateStoryState | undefined
}

export interface LateInput {
  frame: FrameData
  births: readonly FeedRecord[]
  habitable: number
  at: number
  held: boolean
  galaxies?: () => readonly BeatGalaxy[]
}

const EPS_SNAP = 1e-3

interface EraCard {
  beat: TitleBeat
  pin: PinKey
  key: 'eraPeak' | 'eraWaning' | 'eraDim'
}

const CARDS: Partial<Record<number, EraCard>> = {
  [LATE_RANK.peak]: { beat: { title: ERA_TITLES.peak.toUpperCase(), sub: 'new stars form at their fastest', first: true }, pin: 'eraPeak', key: 'eraPeak' },
  [LATE_RANK.waning]: { beat: { title: ERA_TITLES.waning.toUpperCase(), sub: 'fewer new stars are born each age', first: true }, pin: 'eraWaning', key: 'eraWaning' },
  [LATE_RANK.dim]: { beat: { title: ERA_TITLES.dim.toUpperCase(), sub: 'the old stars grow faint', first: true }, pin: 'eraDim', key: 'eraDim' },
}

function notableDraft(text: string, time: number, pin: PinKey): FeedDraft {
  return { tier: 'notable', text, time, subject: noSubject(), pin, source: 'world' }
}

/* The starlight dims only from WANING on: r is the starlight now against the starlight when WANING began. */
export function waningRatio(now: number, atWaning: number | null): number {
  return atWaning !== null && atWaning > 0 ? now / atWaning : 1
}

function sinceText(onset: number, frame: Pick<FrameData, 'time' | 'epochTime'>): string | undefined {
  const then = formatYearsShort(yearsOf(frame.epochTime - (frame.time - onset)))
  return then === formatYearsShort(yearsOf(frame.epochTime)) ? undefined : then
}

export class LateStory {
  private readonly eras: LateEras
  private readonly beats: LateBeats
  private worldSeen = false
  private quietUntil = Number.NEGATIVE_INFINITY
  private births = 0
  private deaths = 0
  private halfDeadSaid = false
  private light = 1
  private lightNow = 0
  private lightAtWaning: number | null = null
  private lastTime: number | null = null
  private readonly history: { t: number; births: number }[] = []
  private readonly d: LateDeps

  constructor(deps: LateDeps) {
    this.d = deps
    const saved = deps.restored
    this.eras = new LateEras(saved?.eras)
    this.beats = new LateBeats(saved?.beats)
    if (saved !== undefined) {
      this.births = saved.births
      this.deaths = saved.deaths
      this.halfDeadSaid = saved.halfDeadSaid
      this.worldSeen = saved.worldSeen
      this.light = saved.light
      this.lightAtWaning = saved.lightAtWaning
      this.lastTime = saved.lastTime
    }
  }

  get rank(): number {
    return this.eras.currentRank
  }

  exportState(): LateStoryState {
    return {
      eras: this.eras.exportState(),
      births: this.births,
      deaths: this.deaths,
      halfDeadSaid: this.halfDeadSaid,
      worldSeen: this.worldSeen,
      light: this.light,
      lightAtWaning: this.lightAtWaning,
      lastTime: this.lastTime,
      beats: this.beats.exportState(),
    }
  }

  tint(): Rgb | null {
    const snapped = Math.abs(1 - this.light) < EPS_SNAP ? 1 : this.light
    return ageTint(snapped)
  }

  observe(input: LateInput): void {
    const { frame, habitable, at } = input
    for (const record of input.births) {
      if (record.type === 'starBorn') {
        this.births++
      } else if (record.type === 'starDied') {
        this.deaths++
      }
    }
    if (input.held) {
      return
    }
    if (habitable > 0 && !this.worldSeen) {
      this.quietUntil = frame.time + BIRTH_WINDOW_S
      this.worldSeen = true
    }
    if (!this.worldSeen) {
      return
    }
    const rate = this.birthRate(frame.time)
    const change = rate === null ? null : this.eras.observe(frame.time, rate)
    this.observeLight(frame)
    if (change !== null && frame.time >= this.quietUntil) {
      this.announce(change, at, frame)
    }
    this.checkHalfDead(frame.time)
    this.noteBeats(this.beats.observe({ time: frame.time, rank: this.eras.currentRank, habitable, births: input.births.filter((r) => r.type === 'starBorn').map((r) => r.time), galaxies: input.galaxies ?? (() => []) }))
  }

  private birthRate(t: number): number | null {
    this.history.push({ t, births: this.births })
    while (this.history.length > 2 && t - this.history[1].t >= BIRTH_WINDOW_S) {
      this.history.shift()
    }
    const first = this.history[0]
    const span = t - first.t
    return span >= BIRTH_WINDOW_S ? (this.births - first.births) / span : null
  }

  private observeLight(frame: FrameData): void {
    this.lightNow = totalStarLight(frame)
    if (this.lightAtWaning === null && this.eras.currentRank >= LATE_RANK.waning) {
      this.lightAtWaning = this.lightNow
    }
    const dt = this.lastTime === null ? 0 : frame.time - this.lastTime
    this.lastTime = frame.time
    const target = this.eras.currentRank >= LATE_RANK.waning ? ageFactor(waningRatio(this.lightNow, this.lightAtWaning)) : 1
    this.light = approach(this.light, target, dt, STAR_TAU_S)
  }

  /* The row goes in when the HUD era switches, dated then; when the era's turning point lies earlier than that, its age is said in the text. */
  private announce(change: LateChange, at: number, frame: FrameData): void {
    const card = CARDS[change.rank]
    if (card === undefined) {
      return
    }
    const message = say(card.key, sinceText(change.at, frame))
    this.d.cards.request(card.beat, at)
    this.d.log.push(notableDraft(message.text, frame.time, card.pin))
    this.d.toasts.push([message])
  }

  private checkHalfDead(time: number): void {
    if (this.halfDeadSaid || this.births < HALF_DEAD_MIN_BORN || this.deaths * 2 < this.births) {
      return
    }
    this.halfDeadSaid = true
    this.d.log.push(notableDraft(say('halfDead').text, time, 'halfDead'))
    this.d.toasts.push([say('halfDead')])
  }

  private noteBeats(events: readonly BeatEvent[]): void {
    for (const event of events) {
      if (event.scope === 'universe') {
        const message = { ...say(event.beat), featured: true }
        this.d.log.push(notableDraft(message.text, event.time, event.beat))
        this.d.toasts.push([message])
      } else {
        const g = event.galaxy
        const text = event.beat === 'lastWorld' ? say('galaxyLastWorld', g.name).text : say('galaxyLastBirth', g.name).text
        this.d.log.push({ tier: 'notable', text, time: event.time, subject: { kind: 'galaxy', id: g.uid, uid: g.uid }, x: g.x, y: g.y, story: true, source: 'galaxy' })
      }
    }
  }
}
