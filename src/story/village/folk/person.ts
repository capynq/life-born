import type { Draws } from '../../../render/closer/draws'
import type { Hurt } from '../../force/hurt'
import { moved } from '../../land/edge/moved'
import { pastRound } from '../../land/footing'
import { FORE, WET } from '../../land/ground/ground.constants'
import type { Cell, Here } from '../../land/here'
import { pastHomes } from '../homes'
import { apart } from '../lay/lie'
import type { Item } from '../../hands/things/load'
import type { Hamlet, Hut } from '../village'
import { FALLEN, PACE, ROOM, WAY, type Side } from './folk.constants'
import type { Looks } from './looks'
import { Hop } from '../roles/hop'
import type { Role } from '../roles/role'

export type Does = 'stand' | 'hoe' | 'draw' | 'chop' | 'sit' | 'inside' | 'lay' | 'strike' | 'pour' | 'plant'
export type Load = 'jar' | 'wood' | 'sheaf' | 'hoe' | null

/* One thing to do at one place: where, what, for how long, which way one looks at it, and what one goes on with in one's hands. */
export interface Stop {
  at: Cell
  does: Does
  lasts: number
  to?: Cell
  takes?: Load
  run?: boolean
  /* What comes of it when he begins. */
  begins?: () => void
  /* What comes of it when it is done. */
  then?: () => void
}

export interface Home {
  hamlet: Hamlet
  hut: Hut
}

/* One of the people on the ground: where he is, what he is about, and how he walks there. */
export class Person implements Cell {
  col = 0
  row = 0
  face: Side = 'front'
  left = false
  gait = 0
  does: Does = 'stand'
  load: Load = null
  /* What he carries for a stranger, or from him. */
  bears: Item | null = null
  /* He is on an errand that no stranger takes his mind off. */
  called = false
  /* What a gift made of him, or of one of his family long ago. */
  role: Role | null = null
  /* His tool has been on the anvil. */
  bright = false
  readonly hop = new Hop()
  waves = false
  /* What he points at in the ground's picture, and whether he lies there though no blow hurt him. */
  points: { x: number; y: number } | null = null
  down = false
  hidden = false
  /* He treads deep water: only his head and arms are over it. */
  swims = false
  /* What a blow left on him. */
  hurt?: Hurt
  /* Seconds he still says no to what is held out to him. */
  refuses = 0
  /* Seconds he has been at what he does. */
  since = 0
  /* Seconds of a look at her or at him that are left; what he was at waits. */
  heed = 0
  late = -1
  todo: Stop[] = []
  private vx = 0
  private vy = 0
  private via: Cell | null = null
  private think = 0
  private walked = 0

  constructor(readonly id: number, readonly looks: Looks, public home: Home, readonly draws: Draws) {}

  put(at: Cell): void {
    this.col = at.col
    this.row = at.row
  }

  /* All he has before him lies `by` from where it was called before. */
  carry(by: Cell): void {
    const { home: { hamlet, hut }, role, called } = this
    this.put(moved(this, by))
    this.home = { hamlet, hut: { ...hut, ...moved(hut, by), out: moved(hut.out, by), door: moved(hut.door, by) } }
    this.via = null
    this.points = null
    this.todo = role !== null || called ? [] : this.todo.map((k) => ({ ...k, at: moved(k.at, by), ...(k.to === undefined ? {} : { to: moved(k.to, by) }) }))
    this.called = false
  }

  /* Seconds before he is on his feet again after a blow. */
  get fallen(): number {
    return this.hurt?.down ?? 0
  }

  /* He is on his back, hurt or not. */
  get lies(): boolean {
    return this.down || this.fallen > FALLEN.rises
  }

  get stop(): Stop | undefined {
    return this.todo[0]
  }

  /* Something else to do, from now on. */
  set(todo: Stop[]): void {
    this.todo = todo
    this.since = 0
    this.does = 'stand'
    this.hidden = false
  }

  turn(dx: number, dy: number): void {
    if (Math.abs(dx) > Math.abs(dy) * 0.8) {
      this.face = 'side'
      this.left = dx < 0
    } else {
      this.face = dy > 0 ? 'front' : 'back'
    }
  }

  lookAt(at: Cell): void {
    this.turn(at.col - this.col, (at.row - this.row) / FORE)
  }

  halt(dt: number): void {
    const e = Math.exp(-dt * PACE.ease)
    this.vx *= e
    this.vy *= e
    this.gait = 0
    this.walked = 0
    this.via = null
  }

  /* On toward a place, round houses and round her; true when he is there or cannot get any nearer. */
  go(dt: number, to: Cell, top: number, here: Here, ship: Cell): boolean {
    const far = apart(this, to)
    this.walked += dt
    if (far < WAY.near || this.walked > WAY.patience) {
      this.halt(dt)
      return true
    }
    this.think -= dt
    if (this.via === null || this.think <= 0) {
      this.think = WAY.think * (0.7 + this.draws.next() * 0.6)
      this.via = pastRound(this, pastHomes([this.home.hamlet], this, to), ship, ROOM.ship)
    }
    const dx = this.via.col - this.col
    const dy = (this.via.row - this.row) / FORE
    const d = Math.hypot(dx, dy) || 1
    const pace = Math.min(top, 4 + far * 3)
    const ease = 1 - Math.exp(-dt * PACE.ease)
    this.vx += ((dx / d) * pace - this.vx) * ease
    this.vy += ((dy / d) * pace - this.vy) * ease
    const col = this.col + this.vx * dt
    const row = this.row + this.vy * FORE * dt
    if (here.at(col, row) < 0 || (here.wet(col, row) > WET.shallow && here.wet(this.col, this.row) <= WET.shallow)) {
      this.halt(dt)
      return true
    }
    this.col = col
    this.row = row
    this.turn(this.vx, this.vy)
    this.gait += (dt * Math.hypot(this.vx, this.vy)) / (this.looks.child ? PACE.childStride : PACE.stride)
    return false
  }
}
