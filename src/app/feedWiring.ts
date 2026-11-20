import { EventFeed } from '../ui/eventFeed'
import type { FeedEntry, FeedWorld } from '../ui/feedPolicy'
import type { KeyValueStorage } from '../ui/onboarding'
import { OverlayToasts, PlanetToasts, ToastPolicy, observedToasts, type ToastDisplay, type ToastSink } from '../ui/toastPolicy'
import type { FeedRecord } from '../worker/feed'
import type { FeedWiringPort } from './ports'

export interface FeedWiringDeps {
  ui: HTMLElement
  storage: KeyValueStorage
  cosmos: boolean
  display: ToastDisplay
  world: FeedWorld
  port: FeedWiringPort
}

export class FeedWiring {
  readonly feed: EventFeed
  readonly toasts: ToastSink
  readonly policy: ToastPolicy
  readonly planets: PlanetToasts
  readonly overlays: OverlayToasts
  private readonly deps: FeedWiringDeps

  constructor(deps: FeedWiringDeps) {
    this.deps = deps
    const port = deps.port
    this.toasts = observedToasts(
      deps.display,
      (message) => {
        this.feed.pushToast(message)
      },
      () => this.feed.isOpen || port.quiet(),
      () => port.speed(),
    )
    this.feed = new EventFeed(deps.ui, deps.storage, deps.world, (entry: FeedEntry) => {
      port.focus(entry)
    })
    this.policy = new ToastPolicy(deps.cosmos)
    this.planets = new PlanetToasts(deps.storage)
    this.overlays = new OverlayToasts(deps.storage)
  }

  intake(batch: readonly FeedRecord[]): void {
    this.feed.pushRecords(batch)
    this.deps.port.flushStories()
  }

  noteEvent(event: Parameters<ToastPolicy['onEvent']>[0], at: number, holeMass: number | undefined): void {
    this.toasts.push(this.policy.onEvent(event, at, holeMass, this.deps.world))
    this.toasts.log(this.policy.logOnly(event, at))
  }
}
