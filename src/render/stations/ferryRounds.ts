import { hash32 } from '../../sim/rng'
import { smoothstep } from '../flight'
import { angleTo, groundAt, wayOut } from './ferryWay'
import { forgetPaces, type GroundPace } from './groundPace'
import { headingAt, stationAt, type StationOrbit, type Vec } from './stationOrbit'
import { AIM_AGAIN_S, AIM_FACES, AIM_FAR, AIM_LEAST_S, AIM_OFF, AIM_S, BEST_WAY, FERRIES_KEPT, FERRY_ROUND, MOST_WAY, SIDE_LOOKS, SIDE_WIDTH, TOWNS_TRIED } from './stations.constants'

/* Where the ferries of a home fly (LB-143): the towns of each round and the side of the world each way goes round by, from the seed, the towns and the clocks. Both are picked for where the ground and the station will be as the craft flies, at the pace they go at now; when that pace changes under a craft in flight, its way swings over to a better one. */

/* A town and the side a way to it bends to, ahead of the station or behind it. */
export interface Landing {
  town: Vec
  side: number
}

/* A way up or down: how far the ground was to have turned at its end when it was picked, when that was last looked at, and what the way still swings over from. */
interface Leg extends Landing {
  meant: number
  seen: number
  from: Landing | null
}

interface Round {
  n: number
  up: Leg
  down: Leg
}

/* The station, the ground under it now and their paces. */
export interface Field {
  orbit: StationOrbit
  k: number
  towns: readonly Vec[]
  turns: number
  pace: GroundPace
}

/* What is left of a way: the shares of it and the moments it goes between. */
interface Stretch {
  s0: number
  s1: number
  begun: number
  ended: number
}

const UNIT = 1 / 4294967296
const { up: UP, dock: STAY, down: DOWN, ground: REST } = FERRY_ROUND
const WHOLE = UP + STAY + DOWN + REST

const rounds = new Map<number, Round>()
const stands: Vec = { x: 0, y: 0, z: 0 }
const spot: Vec = { x: 0, y: 0, z: 0 }
const via: Vec = { x: 0, y: 0, z: 0 }
const out: Vec = { x: 0, y: 0, z: 0 }
const going: Vec = { x: 0, y: 0, z: 0 }
const swung: Landing = { town: { x: 0, y: 0, z: 0 }, side: 1 }

/* Every round is forgotten, as when the universe changes. */
export function forgetFerries(): void {
  rounds.clear()
  forgetPaces()
}

/* How far the ground has turned at a moment of the clock, and where the stations are then. */
const turnsAt = (f: Field, clock: number): number => f.turns + (clock - f.orbit.clock) * f.pace.spin
const orbitAt = ({ orbit: { seed, ring, joined, clock: now, time }, pace }: Field, clock: number): StationOrbit => ({ seed, ring, joined, clock, time: time + (clock - now) * pace.run })

/* The town a way down is best flown to, begun and ended at these moments: in sight when the craft lands, and neither under the station nor behind the world from it. With `near`, one that a craft on its way there can swing over to. */
function townFor(f: Field, begun: number, ended: number, salt: number, near: Vec | null = null): Vec {
  const { towns } = f
  stationAt(orbitAt(f, begun), f.k, spot)
  const turns = turnsAt(f, begun)
  const later = turnsAt(f, ended)
  let best = near ?? towns[0]
  let most = -Infinity
  const n = Math.min(TOWNS_TRIED, towns.length)
  for (let i = 0; i < n; i++) {
    const town = towns.length <= TOWNS_TRIED ? towns[i] : towns[hash32(salt, i) % towns.length]
    if (near !== null && angleTo(town, near) > AIM_FAR) {
      continue
    }
    const first = angleTo(groundAt(town, turns, stands), spot)
    const wide = Math.max(first, angleTo(groundAt(town, later, stands), spot))
    const score = Math.min(0.55, stands.z) - 0.4 * Math.abs(first - BEST_WAY) - (wide > MOST_WAY ? 2 * (wide - MOST_WAY) : 0) + 0.35 * hash32(salt, 64 + i) * UNIT
    if (score > most) {
      most = score
      best = town
    }
  }
  return best
}

/* The side a way goes round by, 1 or -1: the one on which it never has to turn at once as the ground and the station go on; `held` while that one is good enough. */
function sideFor(town: Vec, f: Field, way: Stretch, held = 0): number {
  let before = Infinity
  let behind = Infinity
  for (let i = 0; i <= SIDE_LOOKS; i++) {
    const t = i / SIDE_LOOKS
    const orbit = orbitAt(f, way.begun + (way.ended - way.begun) * t)
    const s = way.s0 + (way.s1 - way.s0) * t
    stationAt(orbit, f.k, spot)
    headingAt(orbit, f.k, going)
    groundAt(town, turnsAt(f, orbit.clock), stands)
    before = Math.min(before, wayOut(stands, spot, going, s, out))
    via.x = -going.x
    via.y = -going.y
    via.z = -going.z
    behind = Math.min(behind, wayOut(stands, spot, via, s, out))
  }
  if (held !== 0 && (held > 0 ? before : behind) >= SIDE_WIDTH) {
    return held
  }
  return behind > before ? -1 : 1
}

const legOf = (town: Vec, f: Field, way: Stretch): Leg => ({ town, side: sideFor(town, f, way), meant: turnsAt(f, way.ended), seen: f.orbit.clock, from: null })

/* Looks at a way again once the ground turns at another pace than when it was picked: at its side, and on the way down (with a `salt`) at its town, if that would be out of sight. */
function aim(leg: Leg, f: Field, way: Stretch, salt: number | null): void {
  const { clock } = f.orbit
  if (leg.from !== null && clock - leg.seen >= AIM_S) {
    leg.from = null
  }
  const turns = turnsAt(f, way.ended)
  if (clock >= way.ended || clock - leg.seen < AIM_AGAIN_S || Math.abs(turns - leg.meant) < AIM_OFF) {
    return
  }
  leg.meant = turns
  leg.seen = clock
  const flying = clock > way.begun
  const done = flying ? (clock - way.begun) / (way.ended - way.begun) : 0
  const left: Stretch = { s0: way.s0 + (way.s1 - way.s0) * done, s1: way.s1, begun: Math.max(way.begun, clock), ended: way.ended }
  const was: Landing = { town: leg.town, side: leg.side }
  if (salt !== null && way.ended - clock >= AIM_LEAST_S && groundAt(leg.town, turns, stands).z < AIM_FACES) {
    leg.town = townFor(f, left.begun, left.ended, salt, flying ? leg.town : null)
  }
  leg.side = sideFor(leg.town, f, left, leg.side)
  leg.from = flying && (was.town !== leg.town || was.side !== leg.side) ? was : null
}

/* What a ferry does in round `n`, begun at the clock's `start`, a way taking `second`: it goes up from the town the round before came down to. */
export function roundOf(key: number, n: number, start: number, second: number, own: number, f: Field): Round {
  const was = rounds.get(key)
  const up: Stretch = { s0: 0, s1: 1, begun: start, ended: start + UP * second }
  const begun = up.ended + STAY * second
  const down: Stretch = { s0: 1, s1: 0, begun, ended: begun + DOWN * second }
  const salt = hash32(own, n)
  if (was?.n === n) {
    aim(was.up, f, up, null)
    aim(was.down, f, down, salt)
    return was
  }
  const from = was?.n === n - 1 ? was.down.town : townFor(f, down.begun - WHOLE * second, down.ended - WHOLE * second, hash32(own, n - 1))
  const round: Round = { n, up: legOf(from, f, up), down: legOf(townFor(f, down.begun, down.ended, salt), f, down) }
  rounds.delete(key)
  rounds.set(key, round)
  if (rounds.size > FERRIES_KEPT) {
    rounds.delete(rounds.keys().next().value as number)
  }
  return round
}

/* Where a way goes at this moment: from or to its town, or between the two while it swings over. */
export function legNow(leg: Leg, clock: number): Landing {
  const { town, side, from, seen } = leg
  if (from === null) {
    return leg
  }
  const share = smoothstep((clock - seen) / AIM_S)
  const wide = angleTo(from.town, town)
  const whole = Math.sin(wide)
  const [a, b] = whole < 1e-3 ? [1 - share, share] : [Math.sin((1 - share) * wide) / whole, Math.sin(share * wide) / whole]
  swung.town.x = a * from.town.x + b * town.x
  swung.town.y = a * from.town.y + b * town.y
  swung.town.z = a * from.town.z + b * town.z
  swung.side = from.side + (side - from.side) * share
  return swung
}
