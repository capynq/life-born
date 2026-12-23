import type { SimEvent } from '../engine/events'
import { civWord } from '../names/civNames'
import { Kind } from '../sim/bodies'
import { STAGE, TP } from '../systems/civ/config'
import { YEARS_PER_GAME_SECOND } from '../systems/star'
import { endLine } from '../ui/civText'
import type { FeedDraft, FocusTarget, PinKey } from '../ui/feedTypes'
import { say, type Message } from '../ui/messages'
import { huesOf, type StoryLook } from '../ui/scenes/look'
import type { ToastSink } from '../ui/toastPolicy'
import type { FrameData } from '../worker/protocol'
import type { CivBook } from './civBook'
import type { SwarmIndex } from './civSwarms'

export const UNITED_CHECK_MS = 2000
/* Looks a resumed universe's first read waits for the map to give its peoples their hues, which its rows keep. */
const HUE_WAITS = 60
/* A galaxy counts as big at 80 stars, as the sim's galaxy records judge it (design 2.9, LB-62). */
export const UNITED_MIN_STARS = 80

export interface UnitedGalaxy {
  uid: number
  name: string
  stars: number
  members: ReadonlySet<number>
  cx: number
  cy: number
}

export interface CivFirstsDeps {
  seed: number
  book: CivBook
  log: { hasPinned(pin: PinKey): boolean; push(draft: FeedDraft): unknown }
  toasts: Pick<ToastSink, 'push'>
  galaxies: () => readonly UnitedGalaxy[]
  /* A people's hue on the map, for the row's picture; below 0 when it has none. */
  hueOf?(civ: number): number
  /* Where a civ lives now, for a toast or row to fly to. */
  whereOf(civ: number, frame: FrameData): FocusTarget | null
  /* The swarm table (W5): a resumed universe that already holds a swarm at a half has had its first megastructure. */
  swarms?: Pick<SwarmIndex, 'anyHalf'>
  /* The one pulse on the star of the first megastructure, when it is told. */
  pulse?(sysId: number, civ: number): void
}

/* The game-s on the sim clock of a world-year: the frame's time less the epoch time since the bang, plus the year in game-s. */
export function timeOfYear(frame: FrameData, year: number): number {
  return frame.time - frame.epochTime + year / YEARS_PER_GAME_SECOND
}

/* A first ready to be told: all but its hues is read from the frame it came in, since the page reuses a frame's buffers. */
interface Telling {
  pin: PinKey
  message: Message
  where: FocusTarget | null
  time: number
  civs: readonly number[]
  toast: boolean
  told?: (() => void) | undefined
}

/* The five civilisation firsts of a universe (design 1.3 and 5, world-sim 11.2): First starfarers, First contact, First megastructure, A galaxy united, First civilisation lost. Each is told once, as one pinned Story row (a Timeline tick) and one toast; a resumed save that already holds one is pinned quietly at its first read, with no toast. Nothing else about civs reaches the feed from here. "A galaxy united" has no sim event: the page checks every UNITED_CHECK_MS whether one civ holds more than half of the open lights (stars with planets) of a galaxy of UNITED_MIN_STARS stars or more, the C2 replay's rule on the page's galaxies. */
export class CivFirsts {
  private armed = false
  private held: Telling[] | null = []
  private waited = 0
  private checked = false
  private unitedAt = Number.NEGATIVE_INFINITY

  constructor(private readonly d: CivFirstsDeps) {}

  observe(frame: FrameData, at: number): void {
    if (!this.armed) {
      this.armed = true
      this.pinExisting(frame)
    }
    if (this.held !== null) {
      if (this.hueless() && this.waited++ < HUE_WAITS) {
        return
      }
      const held = this.held
      this.held = null
      held.forEach((telling) => this.deliver(telling))
    }
    if (at - this.unitedAt >= UNITED_CHECK_MS) {
      this.unitedAt = at
      this.checkUnited(frame, this.checked)
      this.checked = true
    }
  }

  private hueless(): boolean {
    const { book, hueOf } = this.d
    return hueOf !== undefined && book.civs.size > 0 && ![...book.civs.keys()].some((civ) => hueOf(civ) >= 0)
  }

  noteEvent(event: SimEvent, frame: FrameData | null): void {
    if (!this.armed || frame === null) {
      return
    }
    const { seed } = this.d
    if (event.type === 'civStage' && event.stage === STAGE.starfaring) {
      this.tell('firstStarfarers', say('firstStarfarers', civWord(seed, event.civ)), this.d.whereOf(event.civ, frame), frame, event.year, [event.civ])
    } else if (event.type === 'civContact') {
      this.tell('firstContact', say('firstContact', civWord(seed, event.civ), civWord(seed, event.other)), this.d.whereOf(event.civ, frame), frame, event.year, [event.civ, event.other])
    } else if (event.type === 'civSwarmHalf') {
      this.tell('firstMegastructure', say('firstMegastructure', civWord(seed, event.civ)), this.starOf(event.sysId, event.host, frame), frame, event.year, [event.civ], true, () => this.d.pulse?.(event.sysId, event.civ))
    } else if (event.type === 'civEnded') {
      this.tell('firstCivLost', say('firstCivLost', civWord(seed, event.civ), endLine(event.cause).toLowerCase()), this.d.whereOf(event.civ, frame), frame, event.year, [event.civ])
    }
  }

  /* The swarmed star itself, for the toast and the Story row to fly to. */
  private starOf(sysId: number, host: number, frame: FrameData): FocusTarget | null {
    for (let i = 0; i < frame.count; i++) {
      if (frame.id[i] === host) {
        return { subject: { kind: 'system', id: sysId, sysId }, x: frame.x[i], y: frame.y[i], time: frame.time }
      }
    }
    return null
  }

  /* Told now, or held in its turn while the first read waits for the map's hues. */
  private tell(pin: PinKey, message: Message, where: FocusTarget | null, frame: FrameData, year: number, civs: readonly number[], toast = true, told?: () => void): void {
    const telling: Telling = { pin, message, where, time: timeOfYear(frame, year), civs, toast, told }
    if (this.held !== null) {
      this.held.push(telling)
    } else {
      this.deliver(telling)
    }
  }

  private deliver({ pin, message, where, time, civs, toast, told }: Telling): void {
    const { log, toasts } = this.d
    if (log.hasPinned(pin)) {
      return
    }
    log.push({ tier: 'notable', text: message.text, time, subject: where?.subject ?? { kind: 'none', id: -1 }, x: where?.x, y: where?.y, pin, look: this.lookOf(civs), source: 'world' })
    if (toast) {
      toasts.push([{ ...message, where: where ?? undefined }])
    }
    told?.()
  }

  private lookOf(civs: readonly number[]): StoryLook {
    return huesOf(civs.map((civ) => this.d.hueOf?.(civ) ?? -1))
  }

  /* The first read after the page opens: a first that already happened (a resumed save) is pinned at its year when the tables carry it, with no toast. */
  private pinExisting(frame: FrameData): void {
    const { book, seed } = this.d
    let starfarer: { civ: number; year: number } | null = null
    let contact: number | null = null
    for (const info of book.civs.values()) {
      if (info.stage === STAGE.starfaring && (starfarer === null || info.stageYear < starfarer.year)) {
        starfarer = { civ: info.id, year: info.stageYear }
      }
      if ((info.tpMask & (1 << TP.contact)) !== 0 && contact === null) {
        contact = info.id
      }
    }
    if (starfarer !== null) {
      this.tell('firstStarfarers', say('firstStarfarers', civWord(seed, starfarer.civ)), this.d.whereOf(starfarer.civ, frame), frame, starfarer.year, [starfarer.civ], false)
    }
    if (contact !== null) {
      this.tell('firstContact', say('firstContact', civWord(seed, contact), 'another civilisation'), this.d.whereOf(contact, frame), frame, frame.worldYear, [contact], false)
    }
    let lost: { id: number; ended: number; cause: number } | null = null
    for (const e of book.epitaphs.values()) {
      if (lost === null || e.ended < lost.ended) {
        lost = e
      }
    }
    if (lost !== null) {
      this.tell('firstCivLost', say('firstCivLost', civWord(seed, lost.id), endLine(lost.cause).toLowerCase()), null, frame, lost.ended, [lost.id], false)
    }
    const swarm = this.d.swarms?.anyHalf() ?? null
    if (swarm !== null) {
      this.tell('firstMegastructure', say('firstMegastructure', swarm.civ >= 0 ? civWord(seed, swarm.civ) : 'a people now gone'), this.starOf(swarm.sysId, swarm.host, frame), frame, frame.worldYear, [swarm.civ], false)
    }
  }

  private checkUnited(frame: FrameData, toast: boolean): void {
    const { book, log } = this.d
    if (log.hasPinned('galaxyUnited') || book.count === 0) {
      return
    }
    const big = this.d.galaxies().filter((g) => g.stars >= UNITED_MIN_STARS)
    if (big.length === 0) {
      return
    }
    const open = new Array<number>(big.length).fill(0)
    const galaxyOf = new Map<number, number>()
    for (let i = 0; i < frame.count; i++) {
      if (frame.kind[i] !== Kind.Star || frame.sysMask[i] === 0) {
        continue
      }
      const id = frame.id[i]
      const g = big.findIndex((galaxy) => galaxy.members.has(id))
      if (g >= 0) {
        open[g]++
        galaxyOf.set(i, g)
      }
    }
    const held = new Map<number, number>()
    for (let r = 0; r < book.count; r++) {
      const i = book.isMark(r) ? -1 : book.indexOfRow(r)
      const g = i < 0 ? undefined : galaxyOf.get(i)
      if (g !== undefined) {
        const key = g * 65536 + book.civ[r]
        held.set(key, (held.get(key) ?? 0) + 1)
      }
    }
    for (const [key, n] of held) {
      const g = Math.floor(key / 65536)
      if (n * 2 > open[g]) {
        const galaxy = big[g]
        const where: FocusTarget = { subject: { kind: 'galaxy', id: galaxy.uid, uid: galaxy.uid }, x: galaxy.cx, y: galaxy.cy, time: frame.time }
        this.tell('galaxyUnited', say('galaxyUnited', civWord(this.d.seed, key % 65536), galaxy.name), where, frame, frame.worldYear, [key % 65536], toast)
        return
      }
    }
  }
}
