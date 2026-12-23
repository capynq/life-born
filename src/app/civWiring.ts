import type { SimEvent } from '../engine/events'
import type { Command } from '../engine/commands'
import { civTitle, civWord, giveCivNames } from '../names/civNames'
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
import type { ShareView } from '../ui/shareBar'
import { civNoteOf, civPlaceOf, dwellersOf, civTabView, galaxyCivLine } from './civCard'
import { galaxyShares } from './civShare'
import { CivChronicle } from './civChronicle'
import { CivFaces } from './civFaces'
import { CivFirsts, type UnitedGalaxy } from './civFirsts'
import { CivLayer } from './civLayer'
import { CivLooks } from './civLooks'
import { CivNods } from './civNods'
import { CivShields } from './civShields'
import { hueOrFixed } from './swarmScene'
import { swarmTone } from '../render/swarmSize'
import { Flag, Kind } from '../sim/bodies'
import { NOD_HUE } from './civNods.constants'
import { NOD_TEXT } from '../ui/nodText'
import { CivPresence } from './civRosterUi'
import { CivHold } from './civHold'
import { CivWatch, type OpenAsk } from './civWatch'
import { CivTimeline } from './civTimeline'
import type { SwarmRows } from './civSwarms'
import { swarmCardOf, type SwarmCardView } from './swarmCard'
import { trafficCardOf } from './trafficCard'
import { TRAFFIC_YEAR_STEP } from './systemTraffic.constants'
import type { TrafficView } from '../ui/trafficRow'
import type { CivInfo } from './civBook'
import type { PlanetSpec } from '../systems'
import { STAGE } from '../systems/civ/config'
import { WatchMode, type WatchDeps } from './watchMode'

export interface CivPageDeps {
  seed: number
  ui: HTMLElement
  client: { readonly latest: FrameData | null; command(command: Command): void; readonly swarms?: SwarmRows }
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
  pace: { attachPlayer(player: () => boolean): void; attachHold(hold: () => number | null, about: () => { civ: number } | null): void; sync(): void; dropAtOnce(): void }
  /* The HUD's civilisation count: a click flies to the next civ. */
  hudLine?: HTMLElement
  /* A jump to a civ asks the card to open on Civilisation there. */
  civTab?(sysId: number, planet: number | null): void
}

/* What watch mode needs from the page beyond the civ page itself, handed over once the camera and selection exist (main.ts). */
export type WatchWiring = Pick<WatchDeps, 'tips' | 'speed' | 'syncSpeed' | 'selector' | 'cam' | 'camera' | 'reduced' | 'now' | 'world'> & {
  controls: { onTheirPace(action: () => void): void; onRelease(action: () => void): void }
  lifeWatch: { setMindsAction(action: (host: number, slot: number, where: FocusTarget) => void): void }
}

/* What the card shows about civilisations at a place: the Civilisation tab, or one line when there is none (a probe's mark, the save hint). */
export interface CivCardFacts {
  view: CivTabView | null
  note?: string | undefined
  /* A star's swarm (W5): the card's Light captured row, owed to InfoCard.setSwarm. */
  swarm?: SwarmCardView | null
  /* The name of the living people on the selected world, for the card's life lines. */
  dwellers?: string | undefined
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
  private readonly faces: CivFaces
  readonly chronicle = new CivChronicle()
  readonly timeline: CivTimeline
  /* Watch mode (LB-124), once attachWatch ran. */
  watching: WatchMode | null = null
  /* The hold for the civilisation looked at (LB-128), once attachWatch ran. */
  hold: CivHold | null = null
  private picked: string | null = null
  private cardKey = ''
  private trafficKey = ''
  private trafficView: TrafficView | null = null
  /* The wall time of the event being heard, for the first megastructure's pulse. */
  private eventAt = 0
  private cardFacts: CivCardFacts = { view: null }

  constructor(private readonly d: CivPageDeps) {
    const book = this.layer.book
    this.attachNods()
    this.timeline = new CivTimeline(d.seed)
    const shields = new CivShields({ seed: d.seed, book, hues: this.layer.hues, nodOf: (civ) => this.layer.nods?.nodOf(civ) ?? null })
    this.faces = new CivFaces({ seed: d.seed, book, shields })
    this.looks = new CivLooks({ book, hues: this.layer.hues, phase: this.layer.fx.phase })
    this.watch = new CivWatch({ seed: d.seed, book, client: d.client, saved: d.saved, systemOf: d.systemOf, hueOf: (civ) => this.layer.hues.hueOf(civ), log: d.log, toasts: d.toasts, storage: d.storage, autopilot: d.autopilot, visible: () => document.visibilityState === 'visible' })
    this.firsts = new CivFirsts({ seed: d.seed, book, log: d.log, toasts: d.toasts, galaxies: d.galaxies, hueOf: (civ) => this.layer.hues.hueOf(civ), whereOf: (civ, frame) => this.watch.whereOf(civ, frame), swarms: this.layer.swarms, pulse: (sysId, civ) => this.layer.fx.pulse(sysId, civ, 'found', this.eventAt) })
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
    this.presence = new CivPresence({ seed: d.seed, ui: d.ui, layer: this.layer, shields, storage: d.storage, focus: (target) => d.focus(target), civTab: (sysId, planet) => d.civTab?.(sysId, planet), watch: (civ) => this.toggleWatch(civ), watching: () => this.watching?.watched ?? -1 })
    d.hudLine?.addEventListener('click', () => this.nextCiv())
    d.pace.attachPlayer(() => this.watch.player())
    document.addEventListener('visibilitychange', () => {
      d.pace.sync()
    })
  }

  /* The nods to classic science fiction (civNods.ts): their names go into every text, their hues to the map while free; the shields and the card ask the layer. */
  private attachNods(): void {
    const nods = new CivNods(this.d.seed, () => this.d.client.latest)
    this.layer.nods = nods
    this.layer.hues.wishOf = (civ) => {
      const nod = nods.nodOf(civ)
      return nod === null ? -1 : NOD_HUE[nod]
    }
    giveCivNames(this.d.seed, (civ) => {
      const nod = nods.nodOf(civ)
      return nod === null ? null : NOD_TEXT[nod].name
    })
  }

  get asking(): boolean {
    return this.watch.asking
  }

  attachWatch(w: WatchWiring): void {
    const d = this.d
    const mode = new WatchMode({ ...w, seed: d.seed, ui: d.ui, book: this.layer.book, timeline: this.timeline, client: d.client, presence: this.presence, focus: (target) => d.focus(target), civTab: (sysId, planet) => d.civTab?.(sysId, planet), held: () => this.held, dropAtOnce: () => d.pace.dropAtOnce() })
    this.watching = mode
    this.presence.setTips(w.tips)
    const world = w.world
    if (world !== undefined) {
      this.presence.setWorlds(() => world.watch.rows)
    }
    w.controls.onTheirPace(() => mode.backToTheirPace())
    const hold = new CivHold({ seed: d.seed, book: this.layer.book, client: d.client, selector: w.selector, speed: w.speed, watching: () => mode.active, busy: () => d.autopilot(), now: w.now, atWar: (civ) => world?.watch.atWar(civ) === true, dropAtOnce: () => d.pace.dropAtOnce() })
    this.hold = hold
    d.pace.attachHold(() => hold.rate(), () => hold.info)
    w.speed.attachStepBase(() => hold.info?.rate ?? null)
    w.controls.onRelease(() => {
      hold.release()
      d.pace.sync()
    })
    w.lifeWatch.setMindsAction((host, slot, where) => mode.watchWorld(host, slot, where))
  }

  /* W, the rail's and the tab's Watch buttons. */
  toggleWatch(civ?: number): void {
    if (civ === undefined) {
      this.watching?.toggle()
    } else {
      this.watching?.toggleCiv(civ)
    }
  }

  get watchActive(): boolean {
    return this.watching?.active === true
  }

  stopWatch(): void {
    this.watching?.stop()
  }

  /* What a save stores as the clock pick: never their pace. */
  restingSpeed(current: number): number {
    return this.watching?.restingSpeed(current) ?? current
  }

  /* Early every tick (EventsPhase): watch mode's selection check, clock and framing. */
  stepWatch(): void {
    this.watching?.step()
  }

  /* The worker holds the clock at a year a second: an ask is open and a player is present. */
  get held(): boolean {
    return this.watch.asking && this.watch.player()
  }

  private askOf(key: string): OpenAsk | undefined {
    return this.watch.asks.find((ask) => askKey(ask) === key)
  }

  observe(frame: FrameData, at: number): void {
    if (this.d.client.swarms !== undefined) {
      this.layer.swarms.sync(this.d.client.swarms)
    }
    this.watch.observe(frame, at)
    this.firsts.observe(frame, at)
    this.presence.observe(frame, at / 1000)
    this.timeline.observe(this.layer.book)
  }

  noteEvent(event: SimEvent, realTime = 0): void {
    this.eventAt = realTime
    this.chronicle.noteEvent(event)
    this.timeline.noteEvent(event)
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
    this.watching?.render()
    return this.watch.focusLine(year)
  }

  private viewOf(ask: OpenAsk, year: number): AskItemView {
    const { seed } = this.d
    return {
      key: askKey(ask),
      civ: civTitle(seed, ask.civ),
      title: TP_TITLE[ask.tp] ?? '',
      question: tpQuestion(ask.tp, ask.cause, ask.cause >= 0 ? civWord(seed, ask.cause) : 'another civilisation'),
      options: this.watch.optionsOf(ask),
      left: yearsLeftText(ask.deadline, year),
      sent: this.watch.sentOf(ask, year),
    }
  }

  /* The living people on a world now, in words. */
  dwellersAt(hostId: number, planet: number): string | undefined {
    const civ = dwellersOf(this.layer.book, hostId, planet)
    return civ < 0 ? undefined : civWord(this.d.seed, civ)
  }

  /* The card's civ facts for the selected star (planet null) or world, rebuilt only when the book, the roster, the heard turning points, the asks, the map hues, the pause, the place or the wall second changes. `at` is the tick's wall time in ms. */
  cardFor(frame: FrameData, index: number, planet: number | null, at: number): CivCardFacts {
    const sysId = frame.sysId[index] >= 0 ? frame.sysId[index] : frame.id[index]
    const hostId = frame.id[index]
    const book = this.layer.book
    const rung = planet === null ? 0 : this.d.lifeRung(hostId, planet)
    const saved = planet !== null && this.d.saved.planetSaved(sysId, planet)
    const asks = this.watch.asks
    const watched = this.watching?.watched ?? -1
    const key = `${sysId}|${hostId}|${planet}|${rung}|${saved}|${book.rev}|${this.presence.roster.version}|${this.chronicle.rev}|${asks.length}|${Math.floor(at / 1000)}|${watched}|${this.layer.swarms.rev}|${this.layer.hues.size}|${this.layer.hues.changes}|${frame.speed === 0}`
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
              emblemOf: (civ, ended, large) => this.presence.emblemOf(civ, ended, large),
              stageIconOf: (civ, stage) => this.presence.stageIcon(civ, stage),
            },
            place,
          ),
        }
    this.cardFacts.dwellers = planet === null ? undefined : this.dwellersAt(hostId, planet)
    this.cardFacts.swarm = planet === null ? this.swarmOf(frame, index) : null
    if (this.cardFacts.view !== null) {
      const nod = this.layer.nods?.nodOf(this.cardFacts.view.civ) ?? null
      this.cardFacts.view.face = this.faces.lookOf(this.cardFacts.view.civ, this.cardFacts.view.ended)
      this.cardFacts.view.paused = frame.speed === 0
      this.cardFacts.view.motto = nod === null ? '' : NOD_TEXT[nod].line
      this.cardFacts.view.watching = this.cardFacts.view.civ === watched
    }
    return this.cardFacts
  }

  private swarmOf(frame: FrameData, index: number): SwarmCardView | null {
    const mark = this.layer.swarms.of(frame.id[index])
    if (mark === undefined) {
      return null
    }
    const tone = swarmTone(frame.kind[index] === Kind.WhiteDwarf, (frame.flags[index] & Flag.Giant) !== 0, frame.mass[index])
    return swarmCardOf(this.d.seed, mark, (civ) => this.presence.hueOf(civ, false), { ink: (civ) => hueOrFixed(this.layer.hues, civ), tone })
  }

  /* The card's question button: the ask panel shows that ask. */
  pickAsk(key: string): void {
    this.picked = key
  }

  /* The galaxy card's civ line for a galaxy's member ids, or null. */
  /* The Traffic row (LB-133 step 6) over the star's present worlds, or null when nothing flies there: on the star card, and on the planet card of the people's seat world. Rebuilt only when the place, the civ tables, the swarms, the star's craft, the ship rows, the world year's TRAFFIC_YEAR_STEP or the watched system's real trips in flight change. */
  trafficFor(frame: FrameData, index: number, planets: readonly PlanetSpec[], planet: number | null = null): TrafficView | null {
    const host = frame.id[index]
    const book = this.layer.book
    const sysId = frame.sysId[index] >= 0 ? frame.sysId[index] : host
    const flying = this.layer.trips.flying(sysId)
    const key = `${host}|${planet}|${planets.length}|${book.rev}|${this.layer.swarms.rev}|${this.layer.craftKey(host)}|${book.ships.length}|${Math.floor(book.worldYear / TRAFFIC_YEAR_STEP)}|${flying?.join('.') ?? ''}`
    if (key === this.trafficKey) {
      return this.trafficView
    }
    this.trafficKey = key
    let seated: CivInfo | undefined
    for (const info of book.civs.values()) {
      if (info.seatHost === host && info.stage !== STAGE.ended) {
        seated = info
      }
    }
    this.trafficView = planet !== null && seated?.seatSlot !== planet ? null : trafficCardOf({ craft: this.layer.craftAt(host), seated, planets, sysId, ships: book.ships, year: book.worldYear, flying })
    return this.trafficView
  }

  galaxyLine(members: ReadonlySet<number>): string | null {
    return galaxyCivLine(this.d.seed, galaxyShares(this.layer.book, members, 0))
  }

  /* The galaxy card's share bar for a galaxy's members and star count, or null. */
  galaxyShare(members: ReadonlySet<number>, stars: number): ShareView | null {
    return this.presence.shareOf(members, stars)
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
