import { clamp, smooth } from '../../base/math'
import type { Spot } from '../plans/plan'
import { wayTo } from './aims'
import type { Home, Out } from './homes.constants'
import { GREETS, PACE, STOPS, SURE, TURNS } from './keeper.constants'
import { HEAD, HEAD_AT, STRIDE } from './look/body.constants'
import type { Round } from './round'
import { liftedAt } from './warm/warm'
import { leant, turned } from './ways/lain'
import { DARKNESS, DOWN, PICKS } from './ways/ways.constants'

/* What it is about: its round, a hand on the wall to feel a noise, a look at a place, after him, with him in its hand; to pick up what lies there, to feel its way to the lever in the dark, and down on the deck; and its lantern lifted to him. */
export type Does = 'round' | 'listens' | 'looks' | 'after' | 'bears' | 'picks' | 'gropes' | 'down' | 'greets'

const QUARTER = Math.PI / 2
/* Then nothing it sees or hears changes what it does. */
const HELPLESS: ReadonlySet<Does> = new Set(['bears', 'gropes', 'down'])
const { abs, cos, sign } = Math

/* What it knows of him in a step: whether its light is on him, and where he is then. */
export interface Knows { sees: boolean; him: Spot }

/* The old one itself: slow, one thing at a time, and it turns its lamp before its body. */
export class Mind {
  does: Does = 'round'
  /* How long it has been about that. */
  forS = 0
  x: number
  vx = 0
  left = false
  /* Where its lamp looks: 0 right, a quarter down, a half left. It goes from side to side by way of the deck. */
  way: number = TURNS.down
  /* 0 it knows of nobody, 1 it is sure. */
  sure = 0
  gait = 0
  /* Where it saw or heard him last. */
  readonly last: Spot = { x: 0, y: 0 }
  private sideS = 0
  private unseenS = 0
  /* How long it has been at the place it went to. */
  atS = 0
  /* What threw it down, and to which side of its own it lies: 1 on its face, -1 on its back. */
  fell: 'shock' | 'trip' = 'shock'
  private falling = 0
  /* So long it still stands too firm for a hook. */
  steadyS = 0
  /* The light of its house is back: it looks for nobody any more. */
  warm = false
  /* How far its lantern is lifted to him, 0 to 1. */
  lifts = 0

  /* Where it would set him out. */
  exit: Out

  constructor(private readonly home: Home, readonly round: Round) {
    this.exit = home.outs[0]
    this.x = round.now.stands
  }

  /* Where its lamp is, as it stands. */
  get lamp(): Spot {
    const { lifts } = this
    const { x, y } = turned({ x: HEAD_AT.x + HEAD.lifts.x * lifts, y: -HEAD_AT.y + HEAD.lifts.y * lifts }, this.over)
    return { x: this.x + (this.left ? -x : x), y: this.home.floor + y }
  }

  /* The way that looks in the room, as it stands or lies. */
  get looksTo(): number {
    return this.way + (this.left ? -1 : 1) * leant(this.over)
  }

  get shoulder(): Spot {
    return { x: this.x, y: this.home.floor - HEAD_AT.shoulder }
  }

  step(dt: number, { sees, him }: Knows): void {
    this.forS += dt
    this.steadyS = Math.max(0, this.steadyS - dt)
    if (sees) {
      Object.assign(this.last, { x: him.x, y: him.y })
    }
    this.unseenS = sees ? 0 : this.unseenS + dt
    this.sure = clamp(this.sure + (sees ? dt / SURE.rises : this.does === 'after' ? 0 : -dt / SURE.falls))
    this.turnsTo(sees)
    switch (this.does) {
      case 'round':
        this.keeps(dt, sees)
        break
      case 'listens':
        this.listens(dt)
        break
      case 'looks':
        this.looks(dt, sees)
        break
      case 'after':
        this.after(dt)
        break
      case 'picks':
        this.picks(dt)
        break
      case 'gropes':
        this.gropes(dt)
        break
      case 'down':
        this.lies(dt)
        break
      case 'greets':
        this.greets(dt)
        break
      default:
        this.bears(dt)
    }
    this.x = clamp(this.x, ...this.home.track)
  }

  /* Something was to be heard there. True if it minds that. */
  hears({ x, y }: Spot): boolean {
    if (this.does === 'after' || HELPLESS.has(this.does)) {
      return false
    }
    Object.assign(this.last, { x, y })
    if (this.does !== 'listens') {
      this.begins('listens')
    }
    return true
  }

  begins(does: Does): void {
    this.does = does
    this.forS = 0
    this.atS = 0
    this.round.leaves()
    if (does === 'bears') {
      this.exit = this.home.outs.reduce((a, b) => (abs(b.at - this.x) < abs(a.at - this.x) ? b : a))
    }
  }

  /* What it is sure of decides what it does. */
  private turnsTo(sees: boolean): void {
    if (HELPLESS.has(this.does)) {
      return
    }
    if (this.sure >= 1 && this.does !== 'after') {
      this.begins('after')
    } else if (this.does === 'after' && this.unseenS > STOPS.gives) {
      this.sure = SURE.drops
      this.begins('looks')
    } else if (sees && this.sure >= SURE.looks && this.does !== 'after' && this.does !== 'looks') {
      this.begins('looks')
    }
  }

  /* Its lamp first, then its body, then its feet. True once it stands there. */
  private goes(dt: number, x: number, pace: number, way?: number): boolean {
    const off = x - this.x
    const there = abs(off) < PACE.near
    this.turns(dt, way ?? (there ? this.way : off > 0 ? TURNS.down : Math.PI - TURNS.down))
    const faces = there || this.left === off < 0
    const to = there || !faces ? 0 : sign(off) * Math.min(pace, abs(off) * 2 + 2)
    this.walks(dt, to)
    return there
  }

  private walks(dt: number, to: number): void {
    this.vx += (to - this.vx) * (1 - Math.exp(-dt * PACE.starts))
    const by = this.vx * dt
    this.x += by
    this.gait += (abs(by) / STRIDE.long) * (this.vx < 0 === this.left ? 1 : -1)
  }

  private turns(dt: number, to: number): void {
    const most = (this.does === 'after' ? TURNS.after : TURNS.calm) * dt
    this.way += clamp(to - this.way, -most, most)
    const left = cos(this.way) < 0
    this.sideS = left === this.left ? 0 : this.sideS + dt
    if (this.sideS > TURNS.body) {
      this.left = left
      this.sideS = 0
    }
  }

  private keeps(dt: number, sees: boolean): void {
    const { round, round: { now } } = this
    /* What its light falls on makes it stop. */
    if (sees) {
      round.leaves()
      this.goes(dt, this.x, 0, wayTo(this.lamp, this.last))
      return
    }
    const at = round.doesS !== null || this.goes(dt, now.stands, PACE.round * this.home.strides)
    if (at) {
      const down = now.is === 'shines' ? -TURNS.up : TURNS.down
      const way = now.x > now.stands ? down : Math.PI - down
      this.walks(dt, 0)
      this.turns(dt, way)
      if (this.left === now.x < now.stands) {
        round.does(dt)
      }
    }
  }

  private listens(dt: number): void {
    this.walks(dt, 0)
    if (this.forS > STOPS.listens) {
      this.begins('looks')
      this.sure = Math.max(this.sure, SURE.looks)
    }
  }

  /* To where that was; there it looks about, and then lets it be. */
  private looks(dt: number, sees: boolean): void {
    const way = wayTo(this.lamp, this.last)
    if (sees) {
      this.goes(dt, this.x, 0, way)
      return
    }
    const by = this.last.x + (this.last.x > this.x ? -STOPS.by : STOPS.by)
    const near = abs(this.last.x - this.x) <= STOPS.by + PACE.near
    const to = clamp(near ? this.x : by, ...this.home.track)
    const sweep = this.atS > 0 ? Math.sin(this.atS * STOPS.slow) * STOPS.sweeps : 0
    if (this.goes(dt, to, PACE.looks, way + sweep)) {
      this.atS += dt
      if (this.atS > STOPS.looks) {
        this.sure = Math.min(this.sure, SURE.looks / 2)
        this.begins('round')
      }
    }
  }

  /* It goes to what lies there, bends, and holds it before its lamp. */
  private picks(dt: number): void {
    const { last, home: { track } } = this
    const near = abs(last.x - this.x) <= PICKS.by
    const to = clamp(near ? this.x : last.x + (last.x > this.x ? -PICKS.by : PICKS.by), ...track)
    /* Down to it, and to that side of its own feet. */
    const on = last.x < this.x
    const way = on ? Math.max(wayTo(this.lamp, last), QUARTER + PICKS.side) : Math.min(wayTo(this.lamp, last), QUARTER - PICKS.side)
    if (this.goes(dt, to, PACE.looks, way) && this.left === on) {
      this.atS += dt
      if (this.atS > PICKS.bends + PICKS.holds) {
        this.begins('round')
      }
    }
  }

  /* No light: it stands, then goes along the wall to where the lever is, and pushes that up. */
  private gropes(dt: number): void {
    this.sure = 0
    if (this.forS < DARKNESS.stops) {
      this.walks(dt, 0)
      return
    }
    const { breaker } = this.home
    const to = breaker - DARKNESS.by
    if (this.goes(dt, to, DARKNESS.pace, abs(to - this.x) < PACE.near ? TURNS.down : undefined) && !this.left) {
      this.atS += dt
    }
  }

  /* It is thrown down where it stands, or pulled over to `side`: -1 left, 1 right. */
  falls(by: 'shock' | 'trip', side: -1 | 0 | 1): void {
    this.begins('down')
    this.fell = by
    this.falling = side === 0 ? 0 : (side < 0) === this.left ? 1 : -1
    this.vx = side * DOWN.slides
    this.sure = 0
  }

  private lies(dt: number): void {
    this.vx *= Math.exp(-dt * DOWN.rubs)
    this.x += this.vx * dt
    this.sure = 0
    if (this.forS > DOWN[this.fell]) {
      this.steadyS = this.fell === 'trip' ? DOWN.steady : 0
      this.begins('looks')
    }
  }

  /* How far it is down, 0 to 1: at once, and slowly up again. */
  get down(): number {
    return this.does === 'down' ? smooth(0, DOWN.falls, this.forS) * (1 - smooth(DOWN[this.fell] - DOWN.rises, DOWN[this.fell], this.forS)) : 0
  }

  /* So far it lies over, more than 0 on its face. */
  get over(): number {
    return this.falling * this.down
  }

  private after(dt: number): void {
    this.goes(dt, clamp(this.last.x, ...this.home.track), PACE.after, wayTo(this.lamp, this.last))
  }

  /* With him in its hand, to the nearest way out. */
  private bears(dt: number): void {
    const off = this.exit.at - this.x
    this.goes(dt, this.exit.at, PACE.bears * this.home.strides, off > PACE.near ? TURNS.down : Math.PI - TURNS.down)
  }

  /* It turns to him, and lifts its lantern off to him for a while. */
  private greets(dt: number): void {
    const { last } = this
    this.goes(dt, this.x, 0, wayTo(this.lamp, last))
    if (this.atS > 0 || this.left === last.x < this.x) {
      this.atS += dt
    }
    this.lifts = liftedAt(this.atS)
    if (this.atS > GREETS.s) {
      this.begins('round')
    }
  }

  get atDoor(): boolean {
    return abs(this.x - this.exit.at) < PACE.near && this.left
  }

  /* What its light says. */
  get sight(): 'calm' | 'wary' | 'sure' | 'warm' {
    return this.warm ? 'warm' : this.does === 'after' || this.does === 'bears' ? 'sure' : this.sure >= SURE.looks || this.does === 'looks' || this.does === 'listens' ? 'wary' : 'calm'
  }
}
