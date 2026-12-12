import { ART_SCALE } from '../config'
import { tripMarks } from '../render/sceneTrips'
import type { DecodedTrip } from '../worker/sysTripsTables'
import type { TripWatch } from '../app/tripWatch'

export interface TripReadout {
  host: number
  stamp: number
  rows: DecodedTrip[]
}

/* A real trip's craft as the last frame drew it: its row id, its share of the trip, whether it flies home, its loss flash (-1 none) and its head in CSS pixels. */
export interface TripCraftReadout {
  id: number
  kind: number
  u: number
  back: boolean
  flash: number
  x: number
  y: number
  year: number
}

export interface TripHooks {
  sysTrips(): TripReadout
  tripCraft(): TripCraftReadout[]
}

export function installTripHooks(watch: Pick<TripWatch, 'store'>): void {
  const hooks: TripHooks = {
    sysTrips: () => ({ host: watch.store.host, stamp: watch.store.stamp, rows: watch.store.decode() }),
    tripCraft: () => tripMarks().map((m) => ({ id: m.trip.id, kind: m.trip.kind, u: m.trip.u, back: m.trip.back, flash: m.trip.flash, x: (m.x + 0.5) * ART_SCALE, y: (m.y + 0.5) * ART_SCALE, year: m.year })),
  }
  const debugWindow = window as Window & { __lifeborn?: object }
  debugWindow.__lifeborn = Object.assign(debugWindow.__lifeborn ?? {}, hooks)
}
