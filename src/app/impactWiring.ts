import type { SimClient } from '../worker/client'
import type { FrameData } from '../worker/protocol'
import type { SpeedControl } from '../ui/speed'
import { ImpactLook } from './impactLook'
import { ImpactSlow } from './impactSlow'
import { TripWatch } from './tripWatch'
import type { SelectionControl } from './selectionControl'
import type { TickContext } from './tickContext'
import type { WorldLookup } from './worldLookup'

export interface ImpactWiringDeps {
  client: Pick<SimClient, 'watchImpacts'> & Partial<Pick<SimClient, 'watchTrips'>> & { onFrame: ((frame: FrameData) => void) | null }
  lookup: Pick<WorldLookup, 'systemAround' | 'comets' | 'landed'>
  selector: Pick<SelectionControl, 'snapshot' | 'planet' | 'starIndex' | 'endComet'>
  speed: Pick<SpeedControl, 'effective' | 'setRate'>
  pace: { sync(): void }
  watching(): boolean
  busy(): boolean
}

/* The page's impactors of the watched host (LB-129): `look` owns the items and sends the watch, `slow` is the one automatic slow-down, and `trips` (LB-133 sysTrips) watches the same selected star's system for its real in-system trips. `step` runs once a frame in SelectionPhase.resolve, before the selection is read for the tick, so a selected comet that has landed is the target planet in the same tick. */
export class ImpactWiring {
  readonly look: ImpactLook
  readonly slow: ImpactSlow
  readonly trips: TripWatch
  private readonly d: ImpactWiringDeps

  constructor(deps: ImpactWiringDeps) {
    this.d = deps
    this.look = new ImpactLook({ client: deps.client, lookup: deps.lookup })
    this.slow = new ImpactSlow({ speed: deps.speed, sync: () => deps.pace.sync(), watching: deps.watching, busy: deps.busy })
    this.look.attach(deps.client)
    this.trips = new TripWatch((sysId) => deps.client.watchTrips?.(sysId))
    this.trips.attach(deps.client)
    deps.lookup.comets = (key) => this.look.liveItem(key)
    deps.lookup.landed = (slot) => this.look.landedOf(slot)
  }

  step(c: TickContext, frame: FrameData): void {
    const { selector } = this.d
    const star = selector.snapshot().star
    const planet = selector.planet
    const slot = planet === null ? null : planet.index
    const holding = this.look.store.hold
    const held = holding >= 0 ? this.look.liveItem(holding) : undefined
    this.slow.step(star !== null && planet !== null ? `${star}|${planet.index}` : null, held !== undefined && held.slot === slot ? holding : -1)
    const hostStar = selector.starIndex() >= 0 ? star : null
    this.look.step({ frame, systemTime: c.systemTime, systemAlpha: c.systemAlpha, at: c.at, star: hostStar, slot, armed: this.slow.armed })
    this.trips.step(frame, hostStar, c.systemAlpha)
    if (planet !== null && planet.comet !== undefined && this.look.liveItem(planet.comet) === undefined) {
      selector.endComet()
    }
  }
}
