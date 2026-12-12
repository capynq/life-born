import type { DecodedTrip } from '../worker/sysTripsTables'
import type { TripWatch } from '../app/tripWatch'

export interface TripReadout {
  host: number
  stamp: number
  rows: DecodedTrip[]
}

export interface TripHooks {
  sysTrips(): TripReadout
}

export function installTripHooks(watch: Pick<TripWatch, 'store'>): void {
  const hooks: TripHooks = { sysTrips: () => ({ host: watch.store.host, stamp: watch.store.stamp, rows: watch.store.decode() }) }
  const debugWindow = window as Window & { __lifeborn?: object }
  debugWindow.__lifeborn = Object.assign(debugWindow.__lifeborn ?? {}, hooks)
}
