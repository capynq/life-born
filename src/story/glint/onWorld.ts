import type { Flight } from '../flight/flight'
import type { GlobeClient } from '../globes/globeClient'
import { rigPrepsOf } from '../globes/rigPreps'
import type { Finds } from '../hands/finds'
import type { Sights } from '../hints/road/beacon'
import { hangOf, placeOf, type Hang } from '../land/spot'
import { globeTime, type World } from '../system/storySystem'
import { PLACED } from './glint.constants'

export interface GlintPorts {
  flight: Flight
  globes: GlobeClient
  finds: Finds
  /* The game's own time when she came to this star. */
  since: number
  calm: boolean
}

/* A place on a world as it is seen on the picture. On a disc too small for it, or out of the picture, it is the light of that world: then `r` is 0 and it is always lit. */
export interface Shown {
  x: number
  y: number
  r: number
  lit: number
}

/* How a world hangs before her, now or so many of its own seconds later. */
export function hangNow({ flight, globes, since }: Pick<GlintPorts, 'flight' | 'since'> & { globes: Pick<GlobeClient, 'turnOf'> }, w: World, later = 0): Hang {
  const far = Math.hypot(w.x, w.y) || 1
  return hangOf(rigPrepsOf(flight.system)[w.id].prep, { x: -w.x / far, y: -w.y / far }, globeTime(since, flight.t) + later, globes.turnOf(w.id) ?? 0)
}

/* Near enough that its places can be told apart. */
export const isNear = ({ flight: { lens } }: GlintPorts, w: World): boolean => lens.wr(w) >= PLACED.from && lens.has(w, 0)

/* The point of its rim over which a place comes round that is turned away; null while it can be seen, or the disc is too small. */
export function rimAt(ports: GlintPorts, w: World, spot: number): Shown | null {
  const { lens } = ports.flight
  const r = lens.wr(w)
  if (r < PLACED.from || spot < 0 || !lens.has(w)) {
    return null
  }
  const { x, y, front } = placeOf(hangNow(ports, w), spot)
  const far = Math.hypot(x, y) || 1
  return front && far < PLACED.rim ? null : { x: lens.wx(w) + (x / far) * r, y: lens.wy(w) + (y / far) * r, r, lit: 1 }
}

/* Null where one cannot see it. */
export function shownAt(ports: GlintPorts, w: World, spot: number): Shown | null {
  const { lens, far } = ports.flight
  const light = far.of(w)
  const r = lens.wr(w)
  const [x, y] = [lens.wx(w), lens.wy(w)]
  if (r < PLACED.from) {
    return { x: light?.x ?? x, y: light?.y ?? y, r: 0, lit: 1 }
  }
  if (spot < 0 || !lens.has(w)) {
    return light === null ? null : { x: light.x, y: light.y, r: 0, lit: 1 }
  }
  const on = placeOf(hangNow(ports, w), spot)
  return on.front && Math.hypot(on.x, on.y) < PLACED.rim ? { x: x + on.x * r, y: y + on.y * r, r, lit: on.lit } : null
}

/* What her beacon asks of the picture; `chart`: the button of the star map. */
export const sightsOf = (ports: GlintPorts, chart: { readonly at: Sights['map'] }): Sights => ({
  place: (w, cell) => shownAt(ports, w, cell),
  rim: (w, cell) => rimAt(ports, w, cell),
  get map() { return chart.at },
})
