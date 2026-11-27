import type { SimEvent } from '../engine/events'
import type { Command } from '../engine/commands'
import { civTitle, civWord } from '../names/civNames'
import type { SavedRef } from '../save/format'
import { AskPanel, type AskItemView } from '../ui/askPanel'
import { stagePhrase, tpQuestion, TP_TITLE, yearsLeftText } from '../ui/civText'
import { say } from '../ui/messages'
import { CIV_FLAG } from '../features/civs/frame'
import type { FeedDraft, FocusTarget, PinKey } from '../ui/feedTypes'
import type { KeyValueStorage } from '../ui/onboarding'
import type { ToastSink } from '../ui/toastPolicy'
import type { FrameData } from '../worker/protocol'
import type { CivTabView } from '../ui/civTab'
import { civNoteOf, civPlaceOf, civTabView, galaxyCivLine } from './civCard'
import { CivChronicle } from './civChronicle'
import { CivFirsts, type UnitedGalaxy } from './civFirsts'
import { CivLayer } from './civLayer'
import { CivLooks } from './civLooks'
import { CivPresence } from './civRosterUi'
import { CivWatch, type OpenAsk } from './civWatch'

export interface CivPageDeps {
  seed: number
  ui: HTMLElement
  client: { readonly latest: FrameData | null; command(command: Command): void }
  storage: KeyValueStorage
  saved: { readonly rows: readonly SavedRef[]; planetSaved(sysId: number, planet: number): boolean }
  systemOf(bodyId: number): number
  log: { hasPinned(pin: PinKey): boolean; push(draft: FeedDraft): unknown }
  toasts: Pick<ToastSink, 'push' | 'hint'>
  galaxies(): readonly UnitedGalaxy[]
  autopilot(): boolean
  focus(target: FocusTarget): void
  lifeRung(hostId: number, slot: number): number
  /* A panel (Settings, Help, the Codex, the log) covers the view: number keys belong to it, not the ask. */
  covered(): boolean
  pace: { attachPlayer(player: () => boolean): void; sync(): void }
  /* The HUD's civilisation count: a click flies to the next civ. */
  hudLine?: HTMLElement
  /* A jump to a civ asks the card to open on Civilisation there. */
  civTab?(sysId: number, planet: number | null): void
}

/* What the card shows about civilisations at a place: the Civilisation tab, or one line when there is none (a probe's mark, the save hint). */
export interface CivCardFacts {
  view: CivTabView | null
  note?: string | undefined
}

const askKey = (ask: OpenAsk): string => `${ask.civ}:${ask.tp}`

/* The page side of civilisations (LB-9): the C4 map layer, and C5's watch, firsts, ask panel and card lines, built here so main.ts wires one object. It hands the pace control the player flag, and re-syncs the pace when the tab hides or shows (no tick runs in a hidden tab). */
export class CivPage {
  readonly layer = new CivLayer()
  readonly looks: CivLooks
  readonly watch: CivWatch
  readonly firsts: CivFirsts
  readonly panel: AskPanel
  readonly presence: CivPresence
  readonly chronicle = new CivChronicle()
  private picked: string | null = null
  private cardKey = ''
  private cardFacts: CivCardFacts = { view: null }

  constructor(private readonly d: CivPageDeps) {
    const book = this.layer.book
    this.looks = new CivLooks({ book, hues: this.layer.hues, phase: this.layer.fx.phase })
    this.watch = new CivWatch({ seed: d.seed, book, client: d.client, saved: d.saved, systemOf: d.systemOf, log: d.log, toasts: d.toasts, storage: d.storage, autopilot: d.autopilot, visible: () => document.visibilityState === 'visible' })
    this.firsts = new CivFirsts({ seed: d.seed, book, log: d.log, toasts: d.toasts, galaxies: d.galaxies, whereOf: (civ, frame) => this.watch.whereOf(civ, frame) })
    this.panel = new AskPanel(d.ui, {
      choose: (key, option) => {
        const ask = this.askOf(key)
        if (ask !== undefined) {
          this.watch.choose(ask, option)
        }
      },
      show: (key) => {
        const ask = this.askOf(key)
        const frame = d.client.latest
        const where = ask === undefined || frame === null ? null : this.watch.whereOf(ask.civ, frame)
        if (where !== null) {
          d.focus(where)
        }
      },
      pick: (key) => {
        this.picked = key
      },
      keysOff: () => d.covered(),
    })
    this.presence = new CivPresence({ seed: d.seed, ui: d.ui, layer: this.layer, storage: d.storage, focus: (target) => d.focus(target), civTab: (sysId, planet) => d.civTab?.(sysId, planet) })
    d.hudLine?.addEventListener('click', () => this.nextCiv())
    d.pace.attachPlayer(() => this.watch.player())
    document.addEventListener('visibilitychange', () => {
      d.pace.sync()
    })
  }

  get asking(): boolean {
    return this.watch.asking
  }

  /* The worker holds the clock at a year a second: an ask is open and a player is present. */
  get held(): boolean {
    return this.watch.asking && this.watch.player()
  }

  private askOf(key: string): OpenAsk | undefined {
    return this.watch.asks.find((ask) => askKey(ask) === key)
  }

  observe(frame: FrameData, at: number): void {
    this.watch.observe(frame, at)
    this.firsts.observe(frame, at)
    this.presence.observe(frame, at / 1000)
  }

  noteEvent(event: SimEvent, realTime = 0): void {
    this.chronicle.noteEvent(event)
    this.watch.noteEvent(event)
    this.firsts.noteEvent(event, this.d.client.latest)
    this.presence.noteEvent(event, realTime)
  }

  /* The civilisations view (V): stars and gas dim, territories stay. */
  get view(): boolean {
    return this.presence.view
  }

  toggleView(): void {
    this.presence.toggleView()
  }

  /* J: fly to the next civilisation, biggest first. */
  nextCiv(): void {
    this.presence.next(this.d.client.latest)
  }

  /* Every tick: the ask panel, and the HUD focus line while an ask is open (undefined otherwise). */
  tick(frame: FrameData | null): string | undefined {
    const year = frame?.worldYear ?? 0
    const items = this.watch.asks.map((ask) => this.viewOf(ask, year))
    const current = items.find((item) => item.key === this.picked) ?? items[0] ?? null
    this.panel.render(items, current, this.watch.firstAsk ? say('civAskHint').text : undefined)
    return this.watch.focusLine(year)
  }

  private viewOf(ask: OpenAsk, year: number): AskItemView {
    const { seed } = this.d
    return {
      key: askKey(ask),
      civ: civTitle(seed, ask.civ),
      title: TP_TITLE[ask.tp] ?? '',
      question: tpQuestion(ask.tp, ask.cause, ask.cause >= 0 ? civTitle(seed, ask.cause) : 'ANOTHER CIVILISATION'),
      options: this.watch.optionsOf(ask),
      left: yearsLeftText(ask.deadline, year),
      sent: this.watch.sentOf(ask, year),
    }
  }

  /* The card's civ facts for the selected star (planet null) or world, rebuilt only when the book, the roster, the heard turning points, the asks, the place or the wall second changes. `at` is the tick's wall time in ms. */
  cardFor(frame: FrameData, index: number, planet: number | null, at: number): CivCardFacts {
    const sysId = frame.sysId[index] >= 0 ? frame.sysId[index] : frame.id[index]
    const hostId = frame.id[index]
    const book = this.layer.book
    const rung = planet === null ? 0 : this.d.lifeRung(hostId, planet)
    const saved = planet !== null && this.d.saved.planetSaved(sysId, planet)
    const asks = this.watch.asks
    const key = `${sysId}|${hostId}|${planet}|${rung}|${saved}|${book.rev}|${this.presence.roster.version}|${this.chronicle.rev}|${asks.length}|${Math.floor(at / 1000)}`
    if (key === this.cardKey) {
      return this.cardFacts
    }
    this.cardKey = key
    const place = civPlaceOf(book, sysId, hostId, planet)
    const roster = this.presence.roster
    this.cardFacts = place === null
      ? { view: null, note: civNoteOf(this.d.seed, book, sysId, planet, rung, saved) }
      : {
          view: civTabView(
            {
              seed: this.d.seed,
              book,
              chronicle: this.chronicle,
              worldYear: frame.worldYear,
              asks,
              statusOf: (civ, info) => roster.statusOf(civ, info, at / 1000),
              historyOf: (civ) => roster.historyOf(civ),
              hueOf: (civ, ended) => this.presence.hueOf(civ, ended),
              stageIconOf: (civ, stage) => this.presence.stageIcon(civ, stage),
            },
            place,
          ),
        }
    return this.cardFacts
  }

  /* The card's question button: the ask panel shows that ask. */
  pickAsk(key: string): void {
    this.picked = key
  }

  /* The galaxy card's civ line for a galaxy's member ids, or null. */
  galaxyLine(frame: FrameData, members: ReadonlySet<number>): string | null {
    return galaxyCivLine(this.d.seed, this.layer.book, members, (i) => (i < frame.count ? frame.id[i] : -1))
  }

  /* The civ on a saved world for its Codex row: "the Kelani · among the stars". */
  savedLine(hostId: number, planet: number): string | undefined {
    for (const info of this.layer.book.civs.values()) {
      if (info.homeHost === hostId && info.slot === planet) {
        return `${civWord(this.d.seed, info.id)} · ${stagePhrase(info.stage, (info.flags & CIV_FLAG.ice) !== 0).toLowerCase()}`
      }
    }
    return undefined
  }
}
