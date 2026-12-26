import type { Dash } from '../../dash/dash'
import type { Needs } from '../../flight/needs'
import { LAND_RUNG } from '../../../surface/lifeGate'
import { clamp, mix } from '../../base/math'
import type { Screen } from '../../base/screen'
import { Soft } from '../../base/soft'
import { pool } from '../view/pool'
import { paintWay } from '../view/hints'
import type { Cell } from '../here'
import { SHIP } from '../land.constants'
import type { Patch } from '../view/groundView'
import type { News } from '../ports'
import type { Stand } from '../view/ship/hull'
import { windowOf } from '../view/ship/lander'
import type { Will } from '../will'
import { CLOCK, DRIFT, MARK, MOSS, WINDOW } from './aboard.constants'
import { Dream } from './dream'
import { Sleep } from './sleep'
import { NO_HAND, type Hand } from './steer/hand'
import { paintLying } from './steer/paint/lyingRing'
import type { Globe } from './steer/paint/wokenSign'
import { WOKEN } from './steer/steer.constants'
import { Steering } from './steer/steering'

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
  readonly steering: Steering
  /* How far moss has grown over her, 0 to 1. */
  moss = 0
  private next: Next | null = null
  /* The world's own mats lie on the ground she stands on. */
  private mats = false
  /* The keys that brought him in, or that he steered his sleep with, were let go. */
  private free = false
  /* Seconds in which no key counts yet: he was woken, and his hand still lies on them. */
  private slow = 0
  /* The key that lies him down was pressed anew, is still down and has not counted yet. */
  private asks = false
  /* He was aboard in this step. */
  private here = false
  private readonly sill = new Soft(0, 5)
  private readonly drift = new Soft(0, DRIFT.eager)
  private t = 0

  constructor(runTo: (year: number | null, rate?: number) => void, private readonly calm: boolean) {
    this.sleep = new Sleep(runTo)
    this.dream = new Dream(calm)
    this.steering = new Steering(calm)
  }

  /* She comes down out of space, and he sits at her sill. */
  begin(): void {
    this.sill.put(1)
    this.dream.drop()
    this.steering.drop()
    this.moss = 0
    this.mats = false
  }

  /* `next` is what he came in for. */
  enter(next: Next | null = null): void {
    this.next = next
    this.free = this.asks = false
    this.slow = 0
    this.sleep.forget()
  }

  /* One step of time with him aboard; what he wants next, once the land lies still again. */
  step(dt: number, will: Will, aim: Aim, news: News, hand: Hand = NO_HAND): Next | null {
    const { sleep, dream, steering } = this
    this.here = true
    if (this.next === null) {
      const { held } = sleep
      const deaf = this.slow > 0
      const told = this.counts(dt, will)
      sleep.step(dt, told, aim.ship && !aim.mark, news, hand)
      if (held && !sleep.held) {
        this.stirs(sleep.woke === null ? 0 : WOKEN.slow)
      } else {
        this.next = sleep.held || sleep.lying ? null : nextOf(told, { ...aim, out: aim.out && !deaf })
      }
    }
    steering.step(dt, sleep, news, hand)
    dream.haste = steering.hasteOf(sleep)
    return dream.share <= 0 ? this.next : null
  }

  /* The world is no more: he wakes to that, and no key counts. */
  lose(dt: number, news: News): void {
    this.here = true
    this.sleep.lose(news)
    this.steering.step(dt, this.sleep, news, NO_HAND)
  }

  /* Awake; the press that woke him does nothing else. */
  private stirs(slow: number): void {
    this.free = false
    this.slow = slow
  }

  /* What of it counts: what is down since before is no word, though a fresh press beside it is, and just after something woke him only the way off is, which no sleep is steered with. */
  private counts(dt: number, will: Will): Will {
    const deaf = this.slow > 0
    this.slow = Math.max(0, this.slow - dt)
    this.free ||= !deaf && !will.keys && !will.held
    this.asks = will.rest && (will.act || this.asks)
    const act = !deaf && (will.act || this.asks)
    this.asks &&= !act
    const told = { ...will, act, click: this.free ? will.click : null }
    return this.free ? told : { ...told, x: 0, y: 0, keys: false, held: false }
  }

  /* What he has chosen already, while the land still comes to rest. */
  get chosen(): Next | null {
    return this.next
  }

  /* What goes on whether he is aboard or not; `green` is all that is green on the ground now. */
  live(dt: number, inside: boolean, aloft: boolean, green: readonly Patch[], news: News, dash: Dash): void {
    const { sleep, dream } = this
    this.t += dt
    if (!this.here) {
      this.steering.leave(dt)
    }
    this.here = false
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

  /* The mark over her, and the ring that fills until he lies down. */
  mark(p: Screen, at: { x: number; y: number }, stands: boolean): void {
    paintLying(p, at.x, at.y, SHIP.len / 2, stands ? this.sleep.ring : 0)
    if (stands && this.next === null && this.sill.x > 0.5 && !this.sleep.held && !this.sleep.lying && !this.steering.sign.left && this.dream.share <= 0) {
      paintWay(p, at.x, at.y - MARK.up, 1, this.calm ? 0 : this.t)
    }
  }

  /* The years of his sleep, how he steers it, and what woke him; `ship` is her middle in the picture. */
  told(p: Screen, ship: { x: number; y: number }, globe: Globe): void {
    this.steering.paint(p, this.sleep, ship, globe)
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
