import { clamp, hash } from '../../base/math'
import type { Spot } from '../plans/plan'
import { WELL } from '../plans/yardRooms.constants'
import type { Dweller } from '../within/folk/dweller'
import type { Dwellers } from '../within/folk/dwellers'
import { PLAY } from '../within/folk/folk.constants'
import { goes } from '../within/folk/pose'
import type { Ball } from './ball'
import { BALL, GAME, HOOP, THROW } from './ball.constants'
import { floats } from './bounds'

const HANDS = 12
const EDGE = 9

const inside = (v: number, a: number, b: number): number => clamp(v, a + EDGE, b - EDGE)

/* The one in the well who plays: he dives for the ball, has it for a moment, and throws it back, a little harder each time. */
export class Game {
  /* Who has it in his hands. */
  has: Dweller | null = null
  /* How often it has come back to him since they began. */
  rounds = 0
  private left = 0
  private quiet = 0
  /* So long he still looks out for the next. */
  private keen = 0
  private diver: Dweller | null = null
  private n = 0
  private him: Spot | null = null

  constructor(private readonly ball: Ball, private readonly folk: Dwellers, private readonly calm: boolean) {}

  /* It was he who threw it: whoever is in the well is on it, and if nobody is there one comes. */
  thrown(): void {
    this.quiet = Math.max(GAME.quiet, this.toHoop() + GAME.quiet)
    this.keen = GAME.waitsS
    if (this.folk.all.every((q) => q.act !== 'play')) {
      this.folk.sendsTo(PLAY)
    }
  }

  /* A throw at the hoop is his: nobody takes it before it is through. So many seconds until then, or 0. */
  private toHoop(): number {
    const { x, y, vx, vy } = this.ball
    const s = floats(x) && vy !== 0 ? (HOOP.y - y) / vy : 0
    return s > 0 && s < GAME.looksS && Math.abs(x + vx * s - HOOP.x) < HOOP.wide ? s : 0
  }

  /* Nobody holds it any more. */
  lets(): void {
    this.has = null
    this.quiet = GAME.quiet
  }

  step(dt: number, him: Spot | null): void {
    this.him = him
    this.quiet = Math.max(0, this.quiet - dt)
    this.keen = Math.max(0, this.keen - dt)
    if (this.keen === 0) {
      this.rounds = 0
    }
    this.finds()
    const { has, ball } = this
    if (has !== null) {
      const k = 1 - Math.exp(-dt * 14)
      ball.x += (inside(has.x + (has.left ? -7 : 7), WELL.x0, WELL.x1) - ball.x) * k
      ball.y += (has.y - HANDS - ball.y) * k
      ball.vx = ball.vy = 0
      this.left -= dt
      if (this.left <= 0) {
        this.throws(him)
      }
    }
  }

  /* Who plays is led by the ball as long as it is in the well. */
  private finds(): void {
    const { diver, folk, ball } = this
    const on = floats(ball.x) && (this.keen > 0 || !this.calm)
    if (diver !== null && (!on || diver.led !== this.dives)) {
      if (diver.led === this.dives) {
        diver.led = null
        folk.frees(diver)
      }
      this.diver = null
      this.has = null
    }
    if (this.diver === null && on) {
      const q = folk.all.find((k) => k.act === 'play' && k.there && k.led === null && floats(k.x)) ?? null
      if (q !== null) {
        q.led = this.dives
        this.diver = q
      }
    }
  }

  private readonly dives = (q: Dweller, dt: number): void => {
    const { ball, calm, has } = this
    goes(q.want, q.t, q.id, true)
    q.want.floats = 1
    q.want.going = 0
    q.t += dt
    if (has === q) {
      this.holds(q)
      return
    }
    /* Where it will be in a moment, off the walls. */
    const to = { x: inside(ball.x + ball.vx * GAME.ahead, WELL.x0, WELL.x1), y: inside(ball.y + ball.vy * GAME.ahead, WELL.y0, WELL.y1 + 4) + HANDS }
    const [dx, dy] = [to.x - q.x, to.y - q.y]
    const d = Math.hypot(dx, dy)
    const pace = (calm ? GAME.calm : GAME.dives) * (this.keen > 0 ? 1 : 0.35)
    const go = Math.min(d, pace * dt * clamp(d / 14, 0.15, 1))
    if (d > 0.5 && this.quiet < GAME.quiet * 0.6) {
      q.x = inside(q.x + (dx / d) * go, WELL.x0, WELL.x1)
      q.y = clamp(q.y + (dy / d) * go, WELL.y0 + 22, WELL.y1)
      q.left = Math.abs(dx) > 2 ? dx < 0 : q.left
      q.tilt += (clamp((dx / d) * (dy < 0 ? 1.1 : 1.5) * clamp(d / 30), -1.3, 1.3) * (dy < 0 ? 1 : 1) - q.tilt) * (1 - Math.exp(-dt * 6))
    }
    Object.assign(q.want, { al: 4, au: 12, af: 2, bl: 3, bu: 11, bf: 2 })
    if (this.quiet === 0 && Math.hypot(ball.x - q.x, ball.y - (q.y - HANDS)) < GAME.catches + (this.keen > 0 ? 1 : 3)) {
      this.has = q
      this.left = GAME.holdsS / Math.min(1.5, 1 + this.rounds * 0.08)
      if (this.keen > 0) {
        q.hops = 0.5
      }
    }
  }

  private holds(q: Dweller): void {
    const { him } = this
    q.tilt *= 0.86
    q.left = him !== null && this.keen > 0 ? him.x < q.x : q.left
    Object.assign(q.want, { al: 5, au: 10, af: 1, bl: 4, bu: 9, bf: 1 })
  }

  /* To him, if he is where it can come to him; else somewhere into the well. */
  private throws(him: Spot | null): void {
    const { ball } = this
    this.has = null
    this.quiet = GAME.quiet * 2
    if (him !== null && this.keen > 0 && this.meets(him)) {
      const hard = Math.min(GAME.most, 1 + GAME.more * this.rounds++)
      const [dx, dy] = [him.x - ball.x, him.y + THROW.high - ball.y]
      const d = Math.hypot(dx, dy) || 1
      const v = Math.min(GAME.throws * hard, BALL.most) * (this.calm ? 0.6 : 1)
      const s = d / v
      const falls = floats(him.x) ? 0 : (BALL.falls * s) / 2
      ball.goes((dx / d) * v, (dy / d) * v - falls * 0.6)
      this.keen = GAME.waitsS
      return
    }
    const n = ++this.n
    const v = this.calm ? 0 : GAME.throws * 0.62
    const w = hash(n, 961) * Math.PI * 2
    ball.goes(Math.cos(w) * v, Math.sin(w) * v)
  }

  /* He is in the well, or before one of its two doors. */
  private meets(him: Spot): boolean {
    const by = him.x < WELL.x0 ? WELL.x0 - him.x : him.x - WELL.x1
    return floats(him.x) || (by < 60 && him.y > 18 && this.ball.y > 8 && !(this.ball.barred && him.x < WELL.x0))
  }
}
