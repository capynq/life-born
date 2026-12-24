import type { SimEvent } from '../engine/events'
import { CIV_ASK_COLUMNS, CIV_FLAG } from '../features/civs/frame'
import { civName, civTitle, civWord } from '../names/civNames'
import type { SavedRef } from '../save/format'
import { END } from '../systems/civ/config'
import { askOptions, type AskOption } from '../ui/civAsks'
import { endLine, tpWord } from '../ui/civText'
import type { FeedDraft, FocusTarget } from '../ui/feedTypes'
import { say } from '../ui/messages'
import { huesOf, type StoryLook } from '../ui/scenes/look'
import type { KeyValueStorage } from '../ui/onboarding'
import { indexOfId } from '../ui/selection'
import type { ToastSink } from '../ui/toastPolicy'
import type { Command } from '../engine/commands'
import type { FrameData } from '../worker/protocol'
import type { CivBook } from './civBook'
import { timeOfYear } from './civFirsts'

export const WATCH_SYNC_MS = 500
export const ASK_HINT_KEY = 'lifeborn.hint.civAsk'
const ASK_HINT_SHOWN = 'shown'
const FOCUS_MAX_CHARS = 24
/* A sent answer that has not closed its ask after the loop ran this many years past it was refused (an option no longer open): the panel offers the ask again. */
const REFUSED_YEARS = 2

export interface OpenAsk {
  civ: number
  tp: number
  cause: number
  opened: number
  deadline: number
}

export interface CivWatchDeps {
  seed: number
  book: CivBook
  client: { readonly latest: FrameData | null; command(command: Command): void }
  saved: { readonly rows: readonly SavedRef[] }
  systemOf(bodyId: number): number
  /* A people's hue on the map, for the row's picture; below 0 when it has none. */
  hueOf?(civ: number): number
  log: { push(draft: FeedDraft): unknown }
  toasts: Pick<ToastSink, 'push' | 'hint'>
  storage: KeyValueStorage
  /* How to answer is a tip: it obeys the player's switch. */
  tipsOn(): boolean
  /* An autopilot holds the camera (the idle tour, the finale): no player is watching, so the worker neither holds at an ask nor caps the rate. */
  autopilot(): boolean
  visible(): boolean
}

const keyOfAsk = (civ: number, tp: number): string => `${civ}:${tp}`

/* Which civilisations the player watches, and their open asks (LB-9 C5, design 1.4 and 5). Saving a world watches the civ that rises on it: every WATCH_SYNC_MS the saved planets are diffed against what was sent, and each change goes out as a year-keyed civWatch command (any writer of the saved list counts: the B key, a rename that saves, an unsave in the Codex, a resumed save). The civRows `watched` flag is the sim's answer. The open asks come from `civAsks`, oldest first; an answer goes out as civChoice and stays marked sent until its ask closes. Toasts and Story rows for a watched civ: each ask, a turning point it decided alone, its ending; a turning point the player answered gets its Story row only. */
export class CivWatch {
  private readonly sent = new Map<string, string>()
  private syncAt = Number.NEGATIVE_INFINITY
  private asksSeen: Float64Array = new Float64Array(0)
  private list: OpenAsk[] = []
  private readonly answered = new Map<string, { option: number; year: number }>()
  private readonly homes = new Map<number, { host: number; sys: number; slot: number }>()
  private readonly told = new Set<string>()
  private readonly causes = new Map<string, number>()
  /* The answer an ask closed with, until it opens again. */
  private readonly closed = new Map<string, number>()
  private hinted = false

  constructor(private readonly d: CivWatchDeps) {
    this.hinted = d.storage.get(ASK_HINT_KEY) === ASK_HINT_SHOWN
  }

  /* True while a player watches: the page is visible and no autopilot holds the camera. */
  player(): boolean {
    return this.d.visible() && !this.d.autopilot()
  }

  get asks(): readonly OpenAsk[] {
    return this.list
  }

  get asking(): boolean {
    return this.list.length > 0
  }

  /* True until the player answers an ask for the first time with the tips on: the panel shows how to answer. */
  get firstAsk(): boolean {
    return !this.hinted && this.d.tipsOn()
  }

  hintAgain(): void {
    this.hinted = false
    this.d.storage.set(ASK_HINT_KEY, '')
  }

  watched(civ: number): boolean {
    const info = this.d.book.civs.get(civ)
    return info !== undefined && (info.flags & CIV_FLAG.watched) !== 0
  }

  /* After CivLayer.observe in the same tick, so the book holds this frame's rows. */
  observe(frame: FrameData, at: number): void {
    if (at - this.syncAt >= WATCH_SYNC_MS) {
      this.syncAt = at
      this.syncWatch()
    }
    for (const info of this.d.book.civs.values()) {
      if (info.homeHost >= 0 && info.slot >= 0) {
        this.homes.set(info.id, { host: info.homeHost, sys: this.d.book.homeSysOf(info), slot: info.slot })
      }
    }
    this.readAsks(frame)
  }

  private syncWatch(): void {
    const want = new Map<string, string>()
    for (const ref of this.d.saved.rows) {
      if (ref.kind !== 'planet') {
        continue
      }
      const id = `p${ref.id}.${ref.planet}`
      const known = this.sent.get(id)
      want.set(id, known ?? `${this.d.systemOf(ref.id)}:${ref.planet}`)
    }
    for (const [id, key] of this.sent) {
      if (!want.has(id)) {
        this.sent.delete(id)
        this.sendWatch(key, false)
      }
    }
    for (const [id, key] of want) {
      if (!this.sent.has(id)) {
        this.sent.set(id, key)
        this.sendWatch(key, true)
      }
    }
  }

  private sendWatch(key: string, on: boolean): void {
    const [sysId, slot] = key.split(':').map(Number)
    this.d.client.command({ type: 'civWatch', sysId, slot, on })
  }

  private readAsks(frame: FrameData): void {
    const table = frame.civAsks
    if (sameTable(table, this.asksSeen)) {
      return
    }
    this.asksSeen = new Float64Array(table)
    const list: OpenAsk[] = []
    for (let o = 0; o + CIV_ASK_COLUMNS <= table.length; o += CIV_ASK_COLUMNS) {
      list.push({ civ: table[o], tp: table[o + 1], cause: table[o + 2], opened: table[o + 3], deadline: table[o + 4] })
    }
    list.sort((a, b) => a.opened - b.opened || a.civ - b.civ || a.tp - b.tp)
    this.list = list
    for (const ask of list) {
      this.causes.set(keyOfAsk(ask.civ, ask.tp), ask.cause)
      this.closed.delete(keyOfAsk(ask.civ, ask.tp))
    }
    const open = new Set(list.map((ask) => keyOfAsk(ask.civ, ask.tp)))
    for (const key of [...this.answered.keys()]) {
      if (!open.has(key)) {
        this.answered.delete(key)
      }
    }
  }

  /* The answer the player sent for an open ask, or null; a refused one (still open well after it was sent) is forgotten so the panel offers the ask again. */
  sentOf(ask: OpenAsk, year: number): number | null {
    const key = keyOfAsk(ask.civ, ask.tp)
    const sent = this.answered.get(key)
    if (sent === undefined) {
      return null
    }
    if (sent.option >= 0 && year - sent.year > REFUSED_YEARS) {
      this.answered.delete(key)
      return null
    }
    return sent.option
  }

  /* The option a closed ask was decided with, by the player or by the people, or null. */
  decidedOf(ask: OpenAsk): number | null {
    return this.closed.get(keyOfAsk(ask.civ, ask.tp)) ?? null
  }

  /* Sends an answer (an option index of the model, or -1 to let the civ decide at its deadline). */
  choose(ask: OpenAsk, option: number): void {
    const year = this.d.client.latest?.worldYear ?? 0
    this.answered.set(keyOfAsk(ask.civ, ask.tp), { option, year })
    if (this.firstAsk) {
      this.hinted = true
      this.d.storage.set(ASK_HINT_KEY, ASK_HINT_SHOWN)
    }
    if (option >= 0) {
      this.told.add(`chose:${keyOfAsk(ask.civ, ask.tp)}`)
    }
    this.d.client.command({ type: 'civChoice', civ: ask.civ, tp: ask.tp, option })
  }

  optionsOf(ask: OpenAsk): AskOption[] {
    const { book, seed } = this.d
    const civ = book.civs.get(ask.civ)
    const other = book.civs.get(ask.cause)
    const known = ask.cause >= 0
    return askOptions({ tp: ask.tp, cause: ask.cause, stage: civ?.stage ?? 0, lights: civ?.lights ?? 0, otherName: known ? civTitle(seed, ask.cause) : 'Another civilisation', otherWord: known ? civWord(seed, ask.cause) : 'another civilisation', otherLights: other?.lights ?? -1 })
  }

  /* The HUD focus line while an ask is open, short enough for the HUD box: "Choice · Nynolan · 53 yr", or "Choice · 53 yr left" when the name would not fit. */
  focusLine(year: number): string | undefined {
    const ask = this.list[0]
    if (ask === undefined) {
      return undefined
    }
    const left = Math.max(0, Math.ceil(ask.deadline - year))
    const line = `Choice · ${civName(this.d.seed, ask.civ)} · ${left} yr`
    return line.length <= FOCUS_MAX_CHARS ? line : `Choice · ${left} yr left`
  }

  /* The civ's home world, for a toast or row to fly to; null when the frame does not hold it. */
  whereOf(civ: number, frame: FrameData): FocusTarget | null {
    const home = this.homes.get(civ)
    const info = this.d.book.civs.get(civ)
    const host = info?.homeHost ?? home?.host ?? -1
    const at = host < 0 ? -1 : indexOfId(frame.id, frame.count, host)
    if (at < 0) {
      return null
    }
    const sysId = frame.sysId[at] >= 0 ? frame.sysId[at] : frame.id[at]
    const slot = info?.slot ?? home?.slot ?? 0
    return { subject: { kind: 'planet', id: sysId, sysId, planetIndex: slot }, x: frame.x[at], y: frame.y[at], time: frame.time }
  }

  noteEvent(event: SimEvent): void {
    const frame = this.d.client.latest
    if (frame === null) {
      return
    }
    const { seed, toasts } = this.d
    if (event.type === 'civFounded' && event.slot >= 0) {
      this.homes.set(event.civ, { host: -1, sys: event.sysId, slot: event.slot })
      return
    }
    if (event.type === 'civAsk') {
      const key = `ask:${keyOfAsk(event.civ, event.tp)}`
      if (this.told.has(key)) {
        return
      }
      this.told.add(key)
      const where = this.whereOf(event.civ, frame)
      toasts.push([{ ...say('civAsk', civWord(seed, event.civ), tpWord(event.tp)), where: where ?? undefined }])
      return
    }
    if (event.type === 'civTurn' && event.option >= 0 && this.causes.has(keyOfAsk(event.civ, event.tp))) {
      this.closed.set(keyOfAsk(event.civ, event.tp), event.option)
    }
    if (event.type === 'civTurn' && event.option >= 0 && this.watched(event.civ)) {
      this.tellTurn(event.civ, event.tp, event.option, event.year, frame)
      return
    }
    if (event.type === 'civEnded' && this.watched(event.civ)) {
      const where = this.whereOf(event.civ, frame)
      const message = say('civEnded', civWord(seed, event.civ), endLine(event.cause).toLowerCase())
      toasts.push([{ ...message, where: where ?? undefined }])
      this.story(message.text, where, frame, event.year, { scene: event.cause === END.other ? 'war' : 'lost', ...this.hue(event.civ) })
    }
  }

  private tellTurn(civ: number, tp: number, option: number, year: number, frame: FrameData): void {
    const key = keyOfAsk(civ, tp)
    const cause = this.causes.get(key) ?? -1
    this.causes.delete(key)
    const did = this.optionsOf({ civ, tp, cause, opened: year, deadline: year }).find((o) => o.option === option)?.did ?? 'chose their path'
    const where = this.whereOf(civ, frame)
    const chose = this.told.delete(`chose:${key}`)
    const message = chose ? say('civChose', civWord(this.d.seed, civ), did) : say('civDecidedAlone', civWord(this.d.seed, civ), did)
    if (!chose) {
      this.d.toasts.push([{ ...message, where: where ?? undefined }])
    }
    this.story(message.text, where, frame, year, { scene: 'choice', ...this.hue(civ) })
  }

  private hue(civ: number): StoryLook {
    return huesOf([this.d.hueOf?.(civ) ?? -1])
  }

  private story(text: string, where: FocusTarget | null, frame: FrameData, year: number, look: StoryLook): void {
    this.d.log.push({ tier: 'notable', text, time: timeOfYear(frame, year), subject: where?.subject ?? { kind: 'none', id: -1 }, x: where?.x, y: where?.y, look, source: 'world' })
  }
}

function sameTable(a: Float64Array, b: Float64Array): boolean {
  if (a.length !== b.length) {
    return false
  }
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      return false
    }
  }
  return true
}
