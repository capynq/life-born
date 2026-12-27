import { Draws } from '../../../render/closer/draws'
import { hash32 } from '../../../sim/rng'
import { turnTo } from '../../base/math'
import type { Screen } from '../../base/screen'
import { FORE, WET } from '../../land/ground/ground.constants'
import { moved } from '../../land/edge/moved'
import type { Cell, Here, Standing } from '../../land/here'
import type { Tracks } from '../../land/view/tracks'
import { apart, footway, offBy } from '../lay/lie'
import type { Hamlet, People } from '../village'
import { BOAT } from './folk.constants'
import { looksOf, type Looks } from './looks'
import { paintBoat } from './paintBoat'

/* A dugout and the one in it: he goes out over the deep, sits still a while with his line in it, and comes back. */
export class Boat implements Cell {
  col: number
  row: number
  way: number
  pace = 0
  t: number
  /* His line is in the water. */
  fishes = false
  /* A rope has it, and nobody paddles. */
  towed = false
  private to: Cell
  private rests: number
  private ring = 0

  constructor(private spots: readonly Cell[], readonly looks: Looks, private readonly draws: Draws) {
    const at = spots[Math.floor(draws.next() * spots.length)]
    this.col = at.col
    this.row = at.row
    this.to = at
    this.way = draws.next() * 6
    this.t = draws.next() * 50
    this.rests = draws.within(BOAT.rests) * draws.next()
  }

  /* A rope draws it on: its bow comes about to where it goes. */
  drawn(vx: number, vy: number, dt: number): void {
    this.fishes = false
    this.pace = Math.min(BOAT.pace, Math.hypot(vx, vy))
    if (this.pace > 2) {
      this.way += turnTo(this.way, Math.atan2(vy, vx)) * Math.min(1, dt * BOAT.turns * 3)
    }
  }

  carry(by: Cell): void {
    this.spots = this.spots.map((k) => moved(k, by))
    this.to = moved(this.to, by)
    this.col -= by.col
    this.row -= by.row
  }

  /* `looks`: she is overhead, and nobody paddles on. */
  step(dt: number, here: Here, tracks: Tracks, stares: boolean): void {
    this.t += dt
    if (this.towed) {
      return
    }
    if (here.wet(this.col, this.row) === 0) {
      this.pace = 0
      this.fishes = false
      return
    }
    const far = apart(this, this.to)
    this.fishes = far < 4 && this.pace < 2
    if (far < 4) {
      this.rests -= dt
      if (this.rests < 0) {
        this.leave(here)
      }
    }
    const goes = far >= 4 && !stares
    this.pace += ((goes ? Math.min(BOAT.pace, 2 + far * 0.4) : 0) - this.pace) * (1 - Math.exp(-dt * 1.1))
    if (far >= 4) {
      const a = Math.atan2((this.to.row - this.row) / FORE, this.to.col - this.col)
      this.way += turnTo(this.way, a) * Math.min(1, dt * BOAT.turns)
    }
    const next = offBy(this, Math.cos(this.way) * this.pace * dt, Math.sin(this.way) * this.pace * dt)
    if (here.wet(next.col, next.row) >= WET.shallow) {
      this.col = next.col
      this.row = next.row
    } else {
      this.leave(here)
    }
    this.ring -= dt * this.pace
    if (this.ring < 0) {
      this.ring = BOAT.ring
      tracks.ring(this.col - Math.cos(this.way) * 8, this.row - Math.sin(this.way) * 8 * FORE)
    }
  }

  private leave(here: Here): void {
    const free = this.spots.filter((k) => apart(k, this) > 20 && footway((c, r) => deepAs(here, c, r), this, k, 0))
    this.to = free[Math.floor(this.draws.next() * free.length)] ?? this.spots[0]
    this.rests = this.draws.within(BOAT.rests)
  }
}

/* 0 where a boat floats. */
const deepAs = (here: Here, col: number, row: number): number => (here.at(col, row) >= 0 && here.wet(col, row) >= WET.knee ? 0 : 1)

/* The boats of a village, where its water is wide and deep enough for them. */
export function boatsOf(hamlet: Hamlet, people: People, here: Here): Boat[] {
  const { water, seed, huts } = hamlet
  if (water === null) {
    return []
  }
  const draws = new Draws(hash32(seed, 611))
  const spots: Cell[] = []
  for (let k = 0; k < BOAT.tries && spots.length < BOAT.spots; k++) {
    const a = draws.next() * Math.PI * 2
    const d = BOAT.from + draws.next() * (BOAT.to - BOAT.from)
    const at = offBy(water, Math.cos(a) * d, Math.sin(a) * d)
    const wide = [0, 1, 2, 3, 4, 5].every((n) => deepAs(here, at.col + Math.cos(n) * 13, at.row + Math.sin(n) * 13 * FORE) === 0)
    if (wide && (spots.length === 0 || footway((c, r) => deepAs(here, c, r), spots[0], at, 0))) {
      spots.push(at)
    }
  }
  if (spots.length < BOAT.least) {
    return []
  }
  return Array.from({ length: huts.length > BOAT.second ? 2 : 1 }, () => new Boat(spots, looksOf(people, draws, true), draws))
}

export const afloat = (p: Screen, boats: readonly Boat[], here: Here): Standing[] => boats.map((k) => ({ row: k.row, paint: () => paintBoat(p, k, here) }))
