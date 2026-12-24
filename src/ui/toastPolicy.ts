import type { SimEvent } from '../engine/events'
import { Kind } from '../sim/bodies'
import type { Census } from './census'
import type { KeyValueStorage } from './onboarding'
import type { TidalFields } from '../features/binaries'
import { isDisruption } from '../systems/pairDisplay'
import { say, type Message } from './messages'
import type { BookChange, StoryKind } from '../names/book'
import { TOAST_RATE_MS } from './galaxyToasts'
import type { FocusTarget } from './feedTypes'
import { noSubject } from './feedTypes'
import { firstToast, keptToast, savedToast } from './toastKeep'
import { MessagePacer, type Cancel } from './messagePacer'
import { OnceKeys, planetOnceKey } from './onceKeys'

export { GalaxyFirstToasts, GalaxyToasts, TOAST_RATE_MS } from './galaxyToasts'

type StoryLineKey =
  | 'yourStarGiant'
  | 'yourStarRemnant'
  | 'yourStarSupernova'
  | 'yourStarNova'
  | 'yourStarAbsorbs'
  | 'yourStarMerged'
  | 'yourStarScattered'
  | 'yourStarSwallowed'
  | 'yourStarTorn'
  | 'yourStarRunaway'
  | 'yourStarHeart'
  | 'yourStarLost'

const STORY_LINE: Record<Exclude<StoryKind, 'adopted'>, StoryLineKey> = {
  giant: 'yourStarGiant',
  whiteDwarf: 'yourStarRemnant',
  neutronStar: 'yourStarRemnant',
  blackHole: 'yourStarRemnant',
  supernova: 'yourStarSupernova',
  typeIa: 'yourStarSupernova',
  absorbed: 'yourStarAbsorbs',
  nova: 'yourStarNova',
  pairSplit: 'yourStarRunaway',
  heart: 'yourStarHeart',
  mergedInto: 'yourStarMerged',
  scattered: 'yourStarScattered',
  swallowed: 'yourStarSwallowed',
  torn: 'yourStarTorn',
  lost: 'yourStarLost',
}

export function storyMessage(change: BookChange): Message {
  const kind = change.story.kind
  const where: FocusTarget = { subject: noSubject(), x: change.story.x, y: change.story.y, time: change.story.time }
  if (kind === 'adopted') {
    return { ...say('starAdopted', change.name), where }
  }
  return { ...say(STORY_LINE[kind], change.story.text), where }
}

export function storyMessages(changes: readonly BookChange[]): Message[] {
  return changes.map((change) => storyMessage(change))
}

export interface HoleNames {
  galaxyNameOfBody(id: number): string | undefined
}

export const MERGE_HOLE_RATE_MS = 60000

/* `onces` is the list of galaxy and planet firsts told (OnceKeys). */
export interface ToastPolicyState {
  announced: string[]
  onces: string[]
}

export class ToastPolicy {
  private readonly announced = new Set<string>()
  private readonly lastShown = new Map<string, number>()

  constructor(private readonly onces = new OnceKeys()) {}

  exportState(): ToastPolicyState {
    return { announced: [...this.announced], onces: this.onces.list() }
  }

  importState(state: ToastPolicyState): void {
    this.onces.load(state.onces)
    this.announced.clear()
    for (const key of state.announced) {
      this.announced.add(key)
    }
  }

  onEvent(e: SimEvent, now: number, holeMass?: number, names?: HoleNames): Message[] {
    switch (e.type) {
      case 'holesMerged': {
        if (!e.central) {
          return []
        }
        const a = names?.galaxyNameOfBody(e.keepId)
        const b = names?.galaxyNameOfBody(e.lostId)
        return this.limited('centralHolesMerge', now, say('centralHolesMerge', a ?? b, b ?? a))
      }
      case 'nova':
        return this.once('firstNova', say('firstNova'))
      case 'typeIa':
        return this.limited('typeIa', now, say('typeIa'))
      case 'remnantCollapsed':
        return this.limited('remnantCollapsed', now, say('remnantCollapsed'))
      case 'blackHoleCapture':
        return isDisruption((e as Partial<TidalFields>).tidal, holeMass) ? this.once('firstTidal', say('firstTidal')) : []
      case 'starCollision': {
        const messages = this.once('starCollision', say('starCollision'))
        if (e.remnantKind === Kind.BlackHole) {
          messages.push(...this.limited('mergeBlackHole', now, say('mergeBlackHole'), MERGE_HOLE_RATE_MS))
        }
        return messages
      }
      case 'starDied':
        return this.starDied(e)
    }
    return []
  }

  logOnly(e: SimEvent, now: number): Message[] {
    switch (e.type) {
      case 'bang':
        return this.limited('bang', now, say('bang'))
      case 'inflationEnd':
        return this.limited('inflationEnd', now, say('inflationEnd'))
    }
    return []
  }

  onPairs(frame: { count: number; pairStage: ArrayLike<number> }): Message[] {
    if (this.announced.has('firstBinary')) {
      return []
    }
    for (let i = 0; i < frame.count; i++) {
      if (frame.pairStage[i] > 0) {
        return this.once('firstBinary', say('firstBinary'))
      }
    }
    return []
  }

  onCensus(census: Census, time = 0): Message[] {
    if (!census.giant) {
      return []
    }
    const at = census.giantAt
    return this.once('redGiant', say('redGiant')).map((message) => (at === undefined ? message : { ...message, where: { subject: { kind: 'star', id: at.starId }, x: at.x, y: at.y, time } }))
  }

  private starDied(e: Extract<SimEvent, { type: 'starDied' }>): Message[] {
    const messages: Message[] = []
    if (e.supernova) {
      messages.push(...this.once('supernova', say('supernova')))
    }
    if (e.end === 'whiteDwarf') {
      messages.push(...this.once('whiteDwarf', say('whiteDwarf')))
    } else if (e.end === 'neutronStar') {
      const where: FocusTarget = { subject: { kind: 'star', id: e.remnantId }, x: e.x, y: e.y, time: e.time }
      messages.push(...this.once('pulsar', { ...say('pulsar'), where }))
    } else if (e.end === 'blackHole') {
      messages.push(...this.once('stellarBlackHole', say('stellarBlackHole')))
    }
    return messages
  }

  private once(key: string, message: Message): Message[] {
    if (this.announced.has(key)) {
      return []
    }
    this.announced.add(key)
    return [message]
  }

  private limited(key: string, now: number, message: Message, rateMs = TOAST_RATE_MS): Message[] {
    const last = this.lastShown.get(key)
    if (last !== undefined && now - last < rateMs) {
      return []
    }
    this.lastShown.set(key, now)
    return [message]
  }
}

export interface PlanetAnchor {
  starId: number
  x: number
  y: number
}

export interface PlanetObservation {
  systemVisible: boolean
  habitableVisible: boolean
  lavaVisible: boolean
  systemAt?: PlanetAnchor
  habitableAt?: PlanetAnchor
  lavaAt?: PlanetAnchor
}

interface PlanetToast {
  id: string
  visible: keyof PlanetObservation
  key: 'planetarySystem' | 'temperateHabitable' | 'lavaWorld'
  at: 'systemAt' | 'habitableAt' | 'lavaAt'
}

const PLANET_TOASTS: readonly PlanetToast[] = [
  { id: 'system', visible: 'systemVisible', key: 'planetarySystem', at: 'systemAt' },
  { id: 'habitable', visible: 'habitableVisible', key: 'temperateHabitable', at: 'habitableAt' },
  { id: 'lava', visible: 'lavaVisible', key: 'lavaWorld', at: 'lavaAt' },
]

export class PlanetToasts {
  private readonly queue: { toast: PlanetToast; at: PlanetAnchor | undefined }[] = []

  constructor(private readonly onces: OnceKeys) {}

  observe(o: PlanetObservation, time = 0): Message[] {
    for (const toast of PLANET_TOASTS) {
      if (o[toast.visible] && !this.queue.some((entry) => entry.toast === toast) && !this.announced(toast)) {
        this.queue.push({ toast, at: o[toast.at] })
      }
    }
    let next = this.queue.shift()
    while (next !== undefined && this.announced(next.toast)) {
      next = this.queue.shift()
    }
    if (next === undefined) {
      return []
    }
    this.onces.add(planetOnceKey(next.toast.id))
    const at = next.at
    const message = say(next.toast.key)
    return [at === undefined ? message : { ...message, where: { subject: { kind: 'star', id: at.starId }, x: at.x, y: at.y, time } }]
  }

  private announced(toast: PlanetToast): boolean {
    return this.onces.has(planetOnceKey(toast.id))
  }
}

const OVERLAY_TOAST_KEY = 'lifeborn.overlayToast'

export class OverlayToasts {
  constructor(private readonly store: KeyValueStorage) {}

  onEnabled(): Message[] {
    if (this.store.get(OVERLAY_TOAST_KEY) !== null) {
      return []
    }
    this.store.set(OVERLAY_TOAST_KEY, 'shown')
    return [say('overlayRings')]
  }
}

export class ToastPacer {
  admit(messages: readonly Message[]): Message[] {
    return messages.filter(keptToast)
  }
}

export interface ToastDisplay {
  push(messages: readonly string[], onClick?: () => void, picture?: HTMLElement): void
  hint?(text: string): void | (() => void)
}

export interface ToastSink {
  push(messages: readonly Message[], onClick?: () => void): void
  log(messages: readonly Message[]): void
  hint(text: string): void | (() => void)
  releaseHeld?(): void
}

export interface HeldToast {
  message: Message
  onClick: (() => void) | undefined
}

/* While a gate is closed, a toast about a place out of view does not show; a first or a saved-body toast among them is kept (a few, newest, saved ones first) for `releaseHeld`, anything else is dropped. */
export interface ToastGate {
  holds(message: Message): boolean
  keep(held: HeldToast): void
  take(): HeldToast[]
}

export const FIRST_GAP_MS = 3500

export interface ToastTiming {
  clock?: () => number
  later?: (run: () => void, ms: number) => Cancel
}

export const PANEL_HELD_LIMIT = 5

/* Two firsts that land in one frame show a few seconds apart; saved-body toasts show at once, but wait with the firsts while a gate holds them back. While `logOpen` is true nothing shows (quiet mode). While `panelOpen` is true (the Story log, which carries a row of its own) a first or a saved-body toast is kept, a few, newest, and shows when the panel closes; any other toast is only logged. */
export function observedToasts(display: ToastDisplay, observe: (message: Message) => void, logOpen: () => boolean, focus?: (target: FocusTarget) => void, timing: ToastTiming = {}, gate?: ToastGate, panelOpen: () => boolean = () => false): ToastSink {
  const pacer = new ToastPacer()
  const clicks = new Map<Message, (() => void) | undefined>()
  let behindPanel: HeldToast[] = []
  const holdBehindPanel = (held: HeldToast): void => {
    behindPanel.push(held)
    if (behindPanel.length > PANEL_HELD_LIMIT) {
      const droppable = behindPanel.findIndex((h) => !savedToast(h.message))
      behindPanel.splice(droppable < 0 ? 0 : droppable, 1)
    }
  }
  const show = (messages: readonly Message[], onClick?: () => void): void => {
    if (onClick === undefined && focus !== undefined && messages.some((message) => message.where !== undefined)) {
      for (const message of messages) {
        const where = message.where
        display.push([message.text], where === undefined ? undefined : () => focus(where), message.picture)
      }
    } else if (messages.length > 0) {
      display.push(messages.map((message) => message.text), onClick, messages[0].picture)
    }
  }
  const gap = new MessagePacer(
    (out) => {
      for (const message of out) {
        const onClick = clicks.get(message)
        clicks.delete(message)
        if (logOpen()) {
          continue
        }
        if (panelOpen()) {
          holdBehindPanel({ message, onClick })
        } else {
          show([message], onClick)
        }
      }
    },
    timing.clock,
    timing.later,
    FIRST_GAP_MS,
  )
  const present = (messages: readonly Message[], onClick?: () => void): void => {
    const shown = pacer.admit(messages).filter((message) => {
      if (gate === undefined || !gate.holds(message)) {
        return true
      }
      gate.keep({ message, onClick })
      return false
    })
    show(
      shown.filter((message) => !firstToast(message)),
      onClick,
    )
    for (const message of shown.filter(firstToast)) {
      clicks.set(message, onClick)
      gap.push([message])
    }
  }
  const releaseBehindPanel = (): void => {
    if (logOpen()) {
      behindPanel = []
    } else if (!panelOpen() && behindPanel.length > 0) {
      const released = behindPanel
      behindPanel = []
      for (const held of released) {
        present([held.message], held.onClick)
      }
    }
  }
  return {
    push(messages, onClick) {
      for (const message of messages) {
        observe(message)
      }
      releaseBehindPanel()
      if (logOpen()) {
        return
      }
      if (panelOpen()) {
        for (const message of messages.filter(keptToast)) {
          holdBehindPanel({ message, onClick })
        }
        return
      }
      present(messages, onClick)
    },
    releaseHeld() {
      releaseBehindPanel()
      if (gate === undefined || logOpen() || panelOpen()) {
        return
      }
      for (const held of gate.take()) {
        present([held.message], held.onClick)
      }
    },
    log(messages) {
      for (const message of messages) {
        observe(message)
      }
    },
    hint(text) {
      if (display.hint) {
        return display.hint(text)
      }
      display.push([text])
    },
  }
}
