import type { Dash } from '../../dash/dash'
import type { Needs } from '../../flight/needs'
import { LAND_RUNG } from '../../../surface/lifeGate'
import { clamp, mix } from '../../base/math'
import type { Screen } from '../../base/screen'
import { Soft } from '../../base/soft'
import { pool } from '../view/pool'
import { paintWay } from '../view/hints'
import type { Cell } from '../here'
import type { Patch } from '../view/groundView'
import type { News } from '../ports'
import type { Stand } from '../view/ship/hull'
import { windowOf } from '../view/ship/lander'
import type { Will } from '../will'
import { CLOCK, DRIFT, MARK, MOSS, WINDOW } from './aboard.constants'
import { Dream } from './dream'
import { Sleep } from './sleep'

/* What he does next: takes off, moves her a little, goes over to those whose smoke he sees, or climbs out, perhaps toward a place on the screen. */
export type Next = 'rise' | 'hover' | 'away' | 'out'

/* Where the pointer is: on her, on the mark over her, or on smoke that rises beyond the ground. */
export interface Aim {
  ship: boolean
  mark: boolean
  smoke: boolean
  /* E: he climbs out. */
  out?: boolean
}

/* He is aboard, and she stands where she stood: he sleeps, takes off or climbs out again. */
export class Aboard {
  readonly sleep: Sleep
  readonly dream: Dream
  /* How far moss has grown over her, 0 to 1. */
  moss = 0
  private next: Next | null = null
  /* The world's own mats lie on the ground she stands on. */
  private mats = false
  /* The keys that brought him in were let go. */
  private free = false
  private readonly sill = new Soft(0, 5)
  private readonly drift = new Soft(0, DRIFT.eager)
  private t = 0

  constructor(runTo: (year: number | null) => void, private readonly calm: boolean) {
    this.sleep = new Sleep(runTo)
    this.dream = new Dream(calm)
  }

  /* She comes down out of space, and he sits at her sill. */
  begin(): void {
    this.sill.put(1)
    this.dream.drop()
    this.moss = 0
    this.mats = false
  }

  /* `next` is what he came in for. */
  enter(next: Next | null = null): void {
    this.next = next
    this.free = false
  }

  /* One step of time with him aboard; what he wants next, once the land lies still again. */
  step(dt: number, will: Will, aim: Aim, news: News): Next | null {
    const { sleep, dream } = this
    if (this.free && this.next === null) {
      sleep.step(dt, will, aim.ship && !aim.mark, news)
      this.next = sleep.held ? null : nextOf(will, aim)
    } else {
      this.free ||= !will.keys && !will.rest && !will.held
      /* A fresh press on what is shown counts even with a key still down. */
      this.next ??= nextOf({ ...will, keys: false, click: null }, aim)
    }
    return dream.share <= 0 ? this.next : null
  }

  /* What he has chosen already, while the land still comes to rest. */
  get chosen(): Next | null {
    return this.next
  }

  /* What goes on whether he is aboard or not; `green` is all that is green on the ground now. */
  live(dt: number, inside: boolean, aloft: boolean, green: readonly Patch[], news: News, dash: Dash): void {
    const { sleep, dream } = this
    this.t += dt
    /* Life that climbs onto the land while he sleeps leaves no shore bare before the wood is there. */
    this.mats = green.some((k) => k.least !== undefined) || (this.mats && news.rung >= LAND_RUNG)
    dream.step(dt, sleep.asleep, news.prep?.tempK ?? 0, green.find((k) => k.least === undefined)?.r ?? 0, this.mats)
    const lives = sleep.asleep && dream.isGreen
    this.moss = clamp(this.moss + (aloft ? -dt / MOSS.sheds : lives ? dt / MOSS.grows : 0), 0, MOSS.most)
    this.sill.step(inside ? 1 : 0, dt)
    this.drift.step(sleep.asleep && !this.calm ? 1 : 0, dt)
    dash.step(dt, 0)
  }

  /* How far her sill has come up into the picture. */
  get sillUp(): number {
    return this.sill.x
  }

  /* How near a world her old clock thinks she is: asleep the years run past her, and it runs with them. */
  get near(): number {
    return this.sleep.asleep ? (1 - CLOCK) / 0.9 : 1
  }

  /* Where one looks: at her, and while he sleeps a little toward where life began. */
  eye(ship: Cell, life: Cell | undefined): Cell {
    const { x } = this.drift
    if (life === undefined || x < 0.001) {
      return ship
    }
    const toward = (from: number, to: number, most: number): number => from + clamp((to - from) * DRIFT.share, -most, most) * x
    return { col: toward(ship.col, life.col, DRIFT.col), row: toward(ship.row, life.row, DRIFT.row) }
  }

  /* How bright her window is: he is in there, and dims it to sleep. */
  get home(): number {
    const { deep } = this.sleep
    const breath = this.calm ? 0 : Math.sin(this.t * WINDOW.pace) * WINDOW.breath * deep
    return this.sill.x < 0.02 ? 0 : (mix(WINDOW.awake, WINDOW.asleep, deep) + breath) * this.sill.x
  }

  /* The warm light that falls out of it. */
  window(p: Screen, s: Stand): void {
    const { home } = s
    if (home > 0) {
      const [x, y] = windowOf(s)
      p.glow(x, y, s.len * 0.13, WINDOW.warm, home * 0.8, 4)
      p.glow(x, y, s.len * 0.42, WINDOW.warm, home * 0.42, 5)
      pool(p, x, s.y + 3, s.len * 0.5, WINDOW.warm, home * 0.2, 4)
    }
  }

  /* The mark over her. */
  mark(p: Screen, at: { x: number; y: number }, stands: boolean): void {
    if (stands && this.next === null && this.sill.x > 0.5 && !this.sleep.held && this.dream.share <= 0) {
      paintWay(p, at.x, at.y - MARK.up, 1, this.calm ? 0 : this.t)
    }
  }

  /* Her sill when he sits at it. */
  over(p: Screen, { dash, needs }: { dash: Dash; needs: Needs }): void {
    if (this.sill.x > 0.02) {
      dash.paint(p, needs, this.sill.x)
    }
  }
}

function nextOf(will: Will, aim: Aim): Next | null {
  if (will.rise || (will.click !== null && aim.mark)) {
    return 'rise'
  }
  if (will.click !== null && aim.smoke) {
    return 'away'
  }
  if (aim.out === true || (will.click !== null && !aim.ship)) {
    return 'out'
  }
  return will.keys ? 'hover' : null
}
