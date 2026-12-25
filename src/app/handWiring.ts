import type { SimEvent } from '../engine/events'
import { CIV_FLAG } from '../features/civs/frame'
import type { LifeRow } from '../features/life/frame'
import { civTitle } from '../names/civNames'
import type { HandPageState } from './handEarn'
import type { SaveRecord } from '../save/format'
import { Kind } from '../sim/bodies'
import { hostSystemId, hostTraits } from '../systems'
import { RESPONSE, TRAIT_SLOTS } from '../systems/bombardment'
import { handBookOf, hostClimate, hostHandOf } from '../systems/handRows'
import { isPlanetLifeSlot } from '../systems/moons'
import { specFor } from '../systems/specMemo'
import type { StarLight, SystemSpec } from '../systems/types'
import { pinnedFirsts } from '../ui/calendar'
import type { FeedEntry, FocusTarget } from '../ui/feedTypes'
import { handPreviewShown, type HandAction, type HandBarView } from '../ui/handBar'
import { say } from '../ui/messages'
import { indexOfId } from '../ui/selection'
import type { ToastSink } from '../ui/toastPolicy'
import type { SimClient } from '../worker/client'
import type { FrameData } from '../worker/protocol'
import type { CivBook } from './civBook'
import { HandControl, type HandKey } from './handControl'
import { HandEarn } from './handEarn'
import { barViewOf, chipsOf, type HandWorldFacts } from './handView'

export const FIRSTS_SCAN_MS = 1000

export interface HandWiringDeps {
  seed: number
  client: Pick<SimClient, 'command' | 'handPreview' | 'onHandPreview'>
  restored: HandPageState | undefined
  log: { readonly entries: readonly FeedEntry[] }
  saved: { planetSaved(sysId: number, planet: number): boolean }
  life: { rowOf(hostId: number, slot: number): LifeRow | undefined }
  civs: Pick<CivBook, 'civs'>
  lookup: { hostLightOf(frame: FrameData, index: number): StarLight; hostSpecOf(sysId: number): SystemSpec; systemIdOfBody(bodyId: number): number }
  emblemOf(civ: number): string
  planetName(hostId: number, slot: number): string
  toasts: Pick<ToastSink, 'push'>
  paused(): boolean
  /* The page's UI root: whether the card's preview box is on screen (its tab open, the UI shown) is read in it; absent, the hand's own state decides. */
  ui?: ParentNode
}

export interface HandCard {
  bar: HandBarView | null
  /* The tip of the small hand mark by the title, or null for a world your hand never touched. */
  mark: string | null
}

const NO_CARD: HandCard = { bar: null, mark: null }

/* A resumed save's `page.hand`, its pending command kept only while the save's sim queue still holds a hand command with that seq (else it was lost, and its cost must not stay off the budget). */
export function handRestored(record: Pick<SaveRecord, 'page' | 'snapshot'>): HandPageState | undefined {
  const hand = record.page.hand
  const pending = hand?.pending
  if (hand === undefined || pending === undefined) {
    return hand
  }
  const queued = (record.snapshot.pending ?? []).some((entry) => entry.command.type === 'hand' && (entry.command as { seq?: number }).seq === pending.seq)
  return queued ? hand : { earned: hand.earned }
}

/* The page's hand (LB-8 page, powers design 5): earning (HandEarn), the round trips and the budget (HandControl), the card's row and mark (handView), and the one toast, a shield that held on a saved world. Built once by main.ts; the census phase calls observe on each frame, the events phase noteEvent, the card phase cardOf. */
export class HandWiring {
  readonly earn: HandEarn
  readonly control: HandControl
  private grant = 0
  /* The page's view of the shown world's hand, for the dev hook. */
  lastRecord: unknown = null
  private firstsAt = Number.NEGATIVE_INFINITY
  private readonly spared = new Map<string, number>()

  constructor(private readonly d: HandWiringDeps) {
    this.earn = new HandEarn(d.restored)
    this.control = new HandControl({ client: d.client, earned: () => this.earn.sparks + this.grant })
    d.client.onHandPreview = (preview) => {
      this.control.receive(preview)
    }
    this.control.restorePending(d.restored?.pending)
  }

  /* `page.hand`: the earned keys, and the command still in flight when there is one; absent while neither is. */
  exportState(): HandPageState | undefined {
    const earned = this.earn.exportState()
    const pending = this.control.pendingState()
    return pending === null ? earned : { earned: earned?.earned ?? [], pending }
  }

  /* Dev only: sparks for tests and pictures, never saved. */
  devGrant(n: number): void {
    this.grant += n
  }

  observe(frame: FrameData, at: number): void {
    this.control.observe(frame, at)
    if (at - this.firstsAt >= FIRSTS_SCAN_MS) {
      this.firstsAt = at
      this.earn.noteFirsts(pinnedFirsts(this.d.log.entries).map((entry) => entry.pin).filter((pin) => pin !== undefined))
    }
    this.watchShields(frame)
  }

  /* The one hand toast: a shield's `spared` rose, on a saved world. */
  private watchShields(frame: FrameData): void {
    const book = handBookOf(frame.hand)
    for (const [hostId, host] of book.hosts) {
      for (const row of host.shields) {
        const key = `${hostId}:${row.slot}:${row.fromBin}`
        const before = this.spared.get(key)
        this.spared.set(key, row.spared)
        if (before === undefined || row.spared <= before) {
          continue
        }
        const index = indexOfId(frame.id, frame.count, hostId)
        const sysId = index < 0 ? -1 : hostSystemId(frame, index)
        if (index >= 0 && this.d.saved.planetSaved(sysId, row.slot)) {
          const where: FocusTarget = { subject: { kind: 'planet', id: sysId, sysId, planetIndex: row.slot }, x: frame.x[index], y: frame.y[index], time: frame.time }
          this.d.toasts.push([{ ...say('savedWorldShieldHeld', this.d.planetName(hostId, row.slot)), where }])
        }
      }
    }
  }

  noteEvent(event: SimEvent): void {
    if (event.type === 'lifeRose') {
      this.earn.noteRise(event.sysId, event.index, event.to, isPlanetLifeSlot(event.index) && this.d.saved.planetSaved(event.sysId, event.index))
    } else if (event.type === 'civTurn') {
      this.earn.noteTurn(event.civ, event.tp, ((this.d.civs.civs.get(event.civ)?.flags ?? 0) & CIV_FLAG.savedHome) !== 0)
    }
  }

  /* The world this card shows, when it is a planet slot the hand can reach (a rocky or icy world below the trait word, of a star or a white dwarf); else nothing, and no queries. */
  factsOf(frame: FrameData, index: number, slot: number): HandWorldFacts | null {
    const kind = index < 0 ? -1 : frame.kind[index]
    if (kind !== Kind.Star && kind !== Kind.WhiteDwarf) {
      return null
    }
    const sysId = hostSystemId(frame, index)
    const planet = specFor(this.d.seed, sysId).planets.find((p) => p.index === slot)
    if (planet === undefined || planet.index >= TRAIT_SLOTS || !RESPONSE[planet.composition].target) {
      return null
    }
    const hostId = frame.id[index]
    return { planet, traits: hostTraits(frame, index), climate: hostClimate(frame, index), light: this.d.lookup.hostLightOf(frame, index), life: this.d.life.rowOf(hostId, slot), hand: hostHandOf(frame, hostId), time: frame.time }
  }

  /* Each tick from the card phase: the row and mark for the planet shown (slot null for any other card). */
  cardOf(frame: FrameData, index: number, slot: number | null, noting = false): HandCard {
    const facts = slot === null ? null : this.factsOf(frame, index, slot)
    if (facts === null || slot === null) {
      this.control.setTarget(null)
      this.lastRecord = null
      return NO_CARD
    }
    this.control.setTarget({ hostId: frame.id[index], sysId: hostSystemId(frame, index), slot })
    const chips = chipsOf(facts, noting)
    this.lastRecord = { hand: facts.hand ?? null, climate: facts.climate, traits: facts.traits, chips }
    const c = this.control
    const bar = barViewOf({ budget: c.budget, stage: c.stage, open: c.open, paused: this.d.paused(), verdictOf: (key) => c.verdictOf(key) }, facts, {
      civTitle: (civ) => civTitle(this.d.seed, civ),
      civEmblem: (civ) => this.d.emblemOf(civ),
      seatName: (sysId, seatSlot) => this.d.lookup.hostSpecOf(sysId).planets.find((p) => p.index === seatSlot)?.name ?? 'another world',
    }, noting)
    return { bar, mark: chips.length === 0 ? null : chips.map((chip) => chip.tip).join('. ') }
  }

  /* A power's preview is open and on screen: the first Esc closes it and nothing else (LB-130). */
  get previewOpen(): boolean {
    return this.control.previewShown && (this.d.ui === undefined || handPreviewShown(this.d.ui))
  }

  closePreview(): void {
    this.control.dismiss()
  }

  act(action: HandAction): void {
    if (action === 'confirm') {
      this.control.confirm()
    } else if (action === 'cancel') {
      this.control.cancel()
    } else {
      this.control.press(action.press as HandKey)
    }
  }
}
