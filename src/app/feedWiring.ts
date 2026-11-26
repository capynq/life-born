import { EventFeed } from '../ui/eventFeed'
import type { FeedWorld } from '../ui/feedPolicy'
import type { FocusTarget } from '../ui/feedTypes'
import { noSubject } from '../ui/feedTypes'
import { RecordIntake } from './recordIntake'
import type { KeyValueStorage } from '../ui/onboarding'
import type { OnceKeys } from '../ui/onceKeys'
import type { Message } from '../ui/messages'
import { OverlayToasts, PlanetToasts, ToastPolicy, observedToasts, type ToastDisplay, type ToastGate, type ToastSink } from '../ui/toastPolicy'
import type { FeedRecord } from '../worker/feed'
import type { FeedWiringPort } from './ports'

export interface FeedWiringDeps {
  ui: HTMLElement
  storage: KeyValueStorage
  onces: OnceKeys
  display: ToastDisplay
  world: FeedWorld
  port: FeedWiringPort
  isBookmarked: (id: number) => boolean
  isPlanetSaved?: (sysId: number, planet: number) => boolean
  followBookmarks?: (batch: readonly FeedRecord[]) => void
  gate?: ToastGate
}

export class FeedWiring {
  readonly feed: EventFeed
  readonly toasts: ToastSink
  readonly policy: ToastPolicy
  readonly planets: PlanetToasts
  readonly overlays: OverlayToasts
  private readonly deps: FeedWiringDeps
  private readonly records: RecordIntake
  private storyOpen: () => boolean = () => false

  constructor(deps: FeedWiringDeps) {
    this.deps = deps
    const port = deps.port
    this.toasts = observedToasts(
      deps.display,
      (message) => {
        this.feed.pushToast(message)
      },
      () => port.quiet(),
      (target) => {
        port.focus(target)
      },
      undefined,
      deps.gate,
      () => this.feed.isOpen || this.storyOpen(),
    )
    this.feed = new EventFeed(deps.ui, deps.storage, deps.world, (entry) => {
      port.focus(entry)
    })
    this.policy = new ToastPolicy(deps.onces)
    this.planets = new PlanetToasts(deps.onces)
    this.overlays = new OverlayToasts(deps.storage)
    this.records = new RecordIntake({ feed: this.feed, world: deps.world, toasts: this.toasts, isBookmarked: deps.isBookmarked, isPlanetSaved: deps.isPlanetSaved, followBookmarks: deps.followBookmarks, flushStories: () => port.flushStories() })
  }

  /* The Story tab of the codex is a panel of its own beside the dev log; both hold a first or a saved toast until they close. */
  watchStory(open: () => boolean): void {
    this.storyOpen = open
  }

  intake(batch: readonly FeedRecord[]): void {
    this.records.intake(batch)
  }

  noteEvent(event: Parameters<ToastPolicy['onEvent']>[0], at: number, holeMass: number | undefined): void {
    this.toasts.push(placed(this.policy.onEvent(event, at, holeMass, this.deps.world), event))
    this.toasts.log(this.policy.logOnly(event, at))
  }
}

function placed(messages: Message[], event: { time: number; x?: unknown; y?: unknown }): Message[] {
  if (typeof event.x !== 'number' || typeof event.y !== 'number') {
    return messages
  }
  const where: FocusTarget = { subject: noSubject(), x: event.x, y: event.y, time: event.time }
  return messages.map((message) => (message.where === undefined ? { ...message, where } : message))
}
