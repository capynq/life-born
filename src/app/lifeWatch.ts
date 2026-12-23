import type { SimEvent } from '../engine/events'
import type { LifeRow } from '../features/life/frame'
import { hostSystemId } from '../systems'
import { LIFE_CAUSE } from '../systems/life'
import { isPlanetLifeSlot, lifeSlotKind, moonOfLifeSlot } from '../systems/moons'
import { isMinds, lifeLossText } from '../ui/describeLife'
import type { FeedDraft, FeedSubject, FeedWorld, FocusTarget, PinKey } from '../ui/feedTypes'
import { say } from '../ui/messages'
import { indexOfId } from '../ui/selection'
import type { ToastSink } from '../ui/toastPolicy'
import type { FrameData } from '../worker/protocol'
import type { LifeBook } from './lifeBook'
import type { SavedBook } from './savedBodies'

export const LIFE_TOLD_MS = 15000
export const LIFE_BACKFILL_MS = 500

export interface LifeWatchDeps {
  book: LifeBook
  log: { hasPinned(pin: PinKey): boolean; push(draft: FeedDraft): unknown }
  toasts: Pick<ToastSink, 'push'>
  world: Pick<FeedWorld, 'planetName' | 'worldName'>
  saved: Pick<SavedBook, 'planetSaved'>
}

type LifeEvent = Extract<SimEvent, { type: 'lifeRose' | 'lifeFell' }>

const MINDS_RUNG = 7

/* The page's watch over life: it reads the sim's life table into the LifeBook, tells the two firsts of the universe (First life, First minds) once each through the Story, the timeline and one toast, and tells a saved world, and only a saved world, when minds arise on it or its life ends. A first already in the log (a resumed save) is not told again; a life that is already there when the page opens is pinned quietly. Nothing else about life goes to the feed or to a toast. A moon or a rogue (a life slot of 8 or more) may take First life, by its own name; minds and the saved-world lines stay with planets. A fall by your own hand (cause hand, LB-8) is kept for the card but never told. */
export class LifeWatch {
  private mindsAction: ((host: number, slot: number, where: FocusTarget) => void) | null = null
  private armed = false
  private unpinnedSince = Number.NEGATIVE_INFINITY
  private readonly told = new Map<string, number>()
  private readonly d: LifeWatchDeps

  constructor(deps: LifeWatchDeps) {
    this.d = deps
  }

  get book(): LifeBook {
    return this.d.book
  }

  observe(frame: FrameData, at: number): void {
    const read = this.d.book.observe(frame.lifeRows, at)
    if (!read) {
      return
    }
    if (!this.armed) {
      this.armed = true
      this.pinQuietly(frame)
    } else {
      this.pinBackfill(frame, at)
    }
  }

  /* Life rows that arrive with no lifeRose event behind them (the sim back-fills an older save a few game-seconds after load) are pinned quietly, once they have stood for LIFE_BACKFILL_MS with their first still unpinned; a real rise pins itself, with its toast, in the events phase of the same tick. */
  private pinBackfill(frame: FrameData, at: number): void {
    const { log, book } = this.d
    const missing = (!log.hasPinned('firstLife') && firstLifeRow(book.aliveRows, book.aliveWorlds) !== undefined) || (!log.hasPinned('firstMinds') && earliest(book.aliveRows, MINDS_RUNG) !== undefined)
    if (!missing) {
      this.unpinnedSince = Number.NEGATIVE_INFINITY
    } else if (this.unpinnedSince === Number.NEGATIVE_INFINITY) {
      this.unpinnedSince = at
    } else if (at - this.unpinnedSince >= LIFE_BACKFILL_MS) {
      this.unpinnedSince = Number.NEGATIVE_INFINITY
      this.pinQuietly(frame)
    }
  }

  noteEvent(event: SimEvent, at: number): void {
    if (event.type !== 'lifeRose' && event.type !== 'lifeFell') {
      return
    }
    const { book } = this.d
    const planet = isPlanetLifeSlot(event.index)
    if (event.type === 'lifeFell' && event.to < event.from) {
      book.noteFall(event.hostId, event.index, { cause: event.cause, time: event.time, from: event.from, to: event.to })
    }
    if (event.type === 'lifeFell' && event.to === 0 && event.from > 0) {
      book.noteLoss(event.hostId, event.index, { cause: event.cause, time: event.time })
      book.forceRead()
    } else if (event.type === 'lifeRose') {
      book.noteRise(event.hostId, event.index)
      book.forceRead()
    }
    if (!this.armed) {
      return
    }
    if (event.type === 'lifeRose') {
      this.tellFirsts(event)
      if (event.to === MINDS_RUNG && planet) {
        this.tellSaved(event, at, 'savedWorldMinds')
      }
    } else if (event.to === 0 && event.from > 0 && planet && event.cause !== LIFE_CAUSE.hand) {
      this.tellSaved(event, at, 'savedWorldLifeEnded')
    }
  }

  /* Whether this world's life was told to the player just now, so that the zone toast for the same event stays quiet. */
  toldRecently(sysId: number, planet: number, at: number): boolean {
    const when = this.told.get(`${sysId}:${planet}`)
    return when !== undefined && at - when < LIFE_TOLD_MS
  }

  private tellFirsts(event: Extract<LifeEvent, { type: 'lifeRose' }>): void {
    const { log, toasts } = this.d
    const name = this.nameOf(event.hostId, event.sysId, event.index)
    const where: FocusTarget = { subject: subjectOf(event.sysId, event.hostId, event.index), x: event.x, y: event.y, time: event.time }
    if (event.to >= 1 && !log.hasPinned('firstLife')) {
      this.pin('firstLife', say('firstLife', name).text, where)
      toasts.push([{ ...say('firstLife', name), where }])
    }
    if (isMinds(event.to) && isPlanetLifeSlot(event.index) && !log.hasPinned('firstMinds')) {
      this.pin('firstMinds', say('firstMinds', name).text, where)
      const watch = this.mindsAction
      toasts.push([{ ...say('firstMinds', name), where }], watch === null ? undefined : () => watch(event.hostId, event.index, where))
    }
  }

  /* First minds' toast action (LB-124 watch): click to watch the civ that rises there. Without it the toast flies there. */
  setMindsAction(action: (host: number, slot: number, where: FocusTarget) => void): void {
    this.mindsAction = action
  }

  private nameOf(hostId: number, sysId: number, slot: number): string {
    const { world } = this.d
    return isPlanetLifeSlot(slot) ? world.planetName(hostId, slot) : (world.worldName?.(hostId, sysId, slot) ?? '')
  }

  private pin(pin: PinKey, text: string, where: FocusTarget): void {
    this.d.log.push({ tier: 'notable', text, time: where.time, subject: where.subject, x: where.x, y: where.y, pin, source: 'world' })
  }

  private tellSaved(event: LifeEvent, at: number, key: 'savedWorldMinds' | 'savedWorldLifeEnded'): void {
    const { saved, world, toasts, log } = this.d
    if (!saved.planetSaved(event.sysId, event.index)) {
      return
    }
    const name = world.planetName(event.hostId, event.index)
    const message = key === 'savedWorldMinds' ? say('savedWorldMinds', name) : say('savedWorldLifeEnded', name, lifeLossText(event.type === 'lifeFell' ? event.cause : 1).toLowerCase())
    const where: FocusTarget = { subject: subjectOf(event.sysId, event.hostId, event.index), x: event.x, y: event.y, time: event.time }
    this.told.set(`${event.sysId}:${event.index}`, at)
    toasts.push([{ ...message, where }])
    const scene = key === 'savedWorldMinds' ? 'minds' : event.type === 'lifeFell' && event.cause === LIFE_CAUSE.impact ? 'impact' : 'lifeEnds'
    log.push({ tier: 'notable', text: message.text, time: where.time, subject: where.subject, x: where.x, y: where.y, look: { scene }, source: 'world' })
  }

  /* The first read after the page opens: a life already there (a resumed or an older save) is pinned at the time its spell began, with no toast. */
  private pinQuietly(frame: FrameData): void {
    const { log } = this.d
    const rows = this.d.book.aliveRows
    const life = firstLifeRow(rows, this.d.book.aliveWorlds)
    const minds = earliest(rows, MINDS_RUNG)
    for (const [pin, row] of [['firstLife', life], ['firstMinds', minds]] as const) {
      if (row === undefined || log.hasPinned(pin)) {
        continue
      }
      const at = indexOfId(frame.id, frame.count, row.hostId)
      if (at < 0) {
        continue
      }
      const sysId = hostSystemId(frame, at)
      const name = this.nameOf(row.hostId, sysId, row.slot)
      const text = say(pin, name).text
      this.pin(pin, text, { subject: subjectOf(sysId, row.hostId, row.slot), x: frame.x[at], y: frame.y[at], time: frame.time - frame.epochTime + row.since })
    }
  }
}

/* A planet's subject; a moon's is its parent planet, and a rogue's the rogue body itself. */
function subjectOf(sysId: number, hostId: number, slot: number): FeedSubject {
  const kind = lifeSlotKind(slot)
  if (kind === 'rogue') {
    return { kind: 'rogue', id: hostId, sysId }
  }
  return { kind: 'planet', id: sysId, sysId, planetIndex: kind === 'moon' ? moonOfLifeSlot(slot).slot : slot }
}

const firstLifeRow = (planets: readonly LifeRow[], worlds: readonly LifeRow[]): LifeRow | undefined => earliest([...planets, ...worlds], 1)

function earliest(rows: readonly LifeRow[], from: number): LifeRow | undefined {
  let best: LifeRow | undefined
  for (const row of rows) {
    if (row.rung >= from && (best === undefined || row.since < best.since)) {
      best = row
    }
  }
  return best
}
