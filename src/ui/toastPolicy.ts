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
  runaway: 'yourStarRunaway',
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

export interface ToastPolicyState {
  announced: string[]
}

export class ToastPolicy {
  private readonly announced = new Set<string>()
  private readonly lastShown = new Map<string, number>()

  constructor(private readonly cosmos = false) {}

  exportState(): ToastPolicyState {
    return { announced: [...this.announced] }
  }

  importState(state: ToastPolicyState): void {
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
        return this.limited('centralHolesMerge', now, say('centralHolesMerge', a, b))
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
        return this.limited('bang', now, say(this.cosmos ? 'cosmosBang' : 'bang'))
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
      messages.push(...this.once('pulsar', say('pulsar')))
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

const PLANET_TOAST_PREFIX = 'lifeborn.planetToast.'
const PLANET_TOASTS: readonly PlanetToast[] = [
  { id: 'system', visible: 'systemVisible', key: 'planetarySystem', at: 'systemAt' },
  { id: 'habitable', visible: 'habitableVisible', key: 'temperateHabitable', at: 'habitableAt' },
  { id: 'lava', visible: 'lavaVisible', key: 'lavaWorld', at: 'lavaAt' },
]

export class PlanetToasts {
  private readonly queue: { toast: PlanetToast; at: PlanetAnchor | undefined }[] = []

  constructor(private readonly store: KeyValueStorage) {}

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
    this.store.set(PLANET_TOAST_PREFIX + next.toast.id, 'shown')
    const at = next.at
    const message = say(next.toast.key)
    return [at === undefined ? message : { ...message, where: { subject: { kind: 'star', id: at.starId }, x: at.x, y: at.y, time } }]
  }

  private announced(toast: PlanetToast): boolean {
    return this.store.get(PLANET_TOAST_PREFIX + toast.id) !== null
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

export const ROUTINE_TOAST_GAP_MS = 6000
export const CALM_SPEED_MAX = 8
const FEATURED_KEY = /^first|^yourStar|^starAdopted$|^fate/

export function isFeaturedMessage(message: Message): boolean {
  return message.featured === true || FEATURED_KEY.test(message.key)
}

export class ToastPacer {
  private lastRoutine = Number.NEGATIVE_INFINITY

  admit(messages: readonly Message[], now: number, speed: number): Message[] {
    const shown: Message[] = []
    for (const message of messages) {
      if (isFeaturedMessage(message)) {
        shown.push(message)
        continue
      }
      if (speed > CALM_SPEED_MAX || now - this.lastRoutine < ROUTINE_TOAST_GAP_MS) {
        continue
      }
      this.lastRoutine = now
      shown.push(message)
    }
    return shown
  }
}

export interface ToastDisplay {
  push(messages: readonly string[], onClick?: () => void): void
  hint?(text: string): void
}

export interface ToastSink {
  push(messages: readonly Message[], onClick?: () => void): void
  log(messages: readonly Message[]): void
  hint(text: string): void
}

export function observedToasts(
  display: ToastDisplay,
  observe: (message: Message) => void,
  logOpen: () => boolean,
  speed: () => number,
  now: () => number = () => performance.now(),
  focus?: (target: FocusTarget) => void,
): ToastSink {
  const pacer = new ToastPacer()
  return {
    push(messages, onClick) {
      for (const message of messages) {
        observe(message)
      }
      if (!logOpen()) {
        const shown = pacer.admit(messages, now(), speed())
        if (onClick === undefined && focus !== undefined && shown.some((message) => message.where !== undefined)) {
          for (const message of shown) {
            const where = message.where
            display.push([message.text], where === undefined ? undefined : () => focus(where))
          }
        } else if (shown.length > 0) {
          display.push(shown.map((message) => message.text), onClick)
        }
      }
    },
    log(messages) {
      for (const message of messages) {
        observe(message)
      }
    },
    hint(text) {
      if (display.hint) {
        display.hint(text)
        return
      }
      display.push([text])
    },
  }
}
