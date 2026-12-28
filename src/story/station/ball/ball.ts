import { clamp } from '../../base/math'
import type { Spot } from '../plans/plan'
import type { Dwellers } from '../within/folk/dwellers'
import { BALL, THROW } from './ball.constants'
import { fits, floats } from './bounds'
import { Game } from './game'
import { Hoop } from './hoop'
import { Knocks } from './knocks'

/* A wind that takes it along, if there is one. */
type Pulls = (k: Ball, dt: number, heavy?: number) => boolean

/* The ball of the house: it floats in the well, falls and rolls in the rooms, and bounces off whatever it meets. He or one of them may have it. */
export class Ball {
  x: number = BALL.starts.x
  y: number = BALL.starts.y
  vx = 0
  vy = 0
  turn = 0
  /* He has it in his hands. */
  his = false
  readonly hoop = new Hoop()
  readonly game: Game
  readonly knocks = new Knocks()
  /* The door to the well is shut. */
  barred = false
  /* What the wind takes to the hole goes through it. */
  holed = false
  /* It is out there, and so long until there is another. */
  lost = 0
  private spin = 0

  constructor(private readonly folk: Dwellers, readonly calm = false) {
    this.game = new Game(this, folk, calm)
    if (!calm) {
      this.vx = 5
      this.vy = -9
      this.spin = 1.4
    }
  }

  take(): void {
    this.game.lets()
    this.his = true
    this.vx = this.vy = this.spin = 0
  }

  /* Out of his hands, as fast as he goes himself. */
  drops(vx = 0, vy = 0): void {
    if (this.his) {
      this.his = false
      this.goes(vx, vy)
    }
  }

  goes(vx: number, vy: number): void {
    const v = Math.hypot(vx, vy)
    const k = v > BALL.most ? BALL.most / v : 1
    this.vx = vx * k
    this.vy = vy * k
    this.spin = clamp(this.vx * BALL.spins * 0.5, -11, 11)
  }

  /* From his hand to that place: straight where nothing weighs, else in the bow that comes down there. */
  throwTo(to: Spot): void {
    const [dx, dy] = [to.x - this.x, to.y - this.y]
    const s = clamp(Math.hypot(dx, dy) / THROW.pace, THROW.least, THROW.longest)
    this.his = false
    this.goes(dx / s, dy / s - (floats(this.x) ? 0 : (BALL.falls * s) / 2))
    this.game.thrown()
  }

  /* It is before him, on the side he looks to. Where there is no room for it there, nearer to him. */
  bears(him: Spot, left: boolean): void {
    for (let far: number = THROW.hand; far >= 0; far--) {
      const x = him.x + (left ? -far : far)
      for (const y of [him.y + THROW.high, him.y]) {
        if (fits(x, y, BALL.r, this.barred)) {
          this.x = x
          this.y = y
          return
        }
      }
    }
  }

  /* `him`: his middle while he is in there. */
  step(dt: number, him: Spot | null, pulls?: Pulls): void {
    this.hoop.step(dt)
    this.knocks.step(dt)
    if (this.lost > 0) {
      this.waits(dt, him)
      return
    }
    if (this.his) {
      if (him === null) {
        this.drops()
      }
      return
    }
    this.game.step(dt, him)
    if (this.game.has) {
      return
    }
    if (pulls?.(this, dt, 1.25) === true) {
      if (this.holed) {
        this.lost = BALL.anew.afterS
        return
      }
      this.vx *= 0.2
      this.vy *= 0.2
    }
    this.flies(dt)
  }

  /* Nobody sees where it comes from: not while he is in the well. */
  private waits(dt: number, him: Spot | null): void {
    this.lost = Math.max(him !== null && floats(him.x) ? dt : 0, this.lost - dt)
    if (this.lost === 0) {
      this.anew()
    }
  }

  anew(): void {
    const { starts, anew } = BALL
    this.lost = 0
    this.x = starts.x
    this.y = this.calm ? starts.y : anew.y
    this.goes(this.calm ? 0 : 3, this.calm ? 0 : anew.vy)
  }

  private flies(dt: number): void {
    const free = floats(this.x)
    const slows = (this.calm ? BALL.rests : free ? BALL.floats : 1) ** dt
    if (!free || (free && (this.calm || Math.hypot(this.vx, this.vy) > BALL.still + 3))) {
      this.vx *= slows
      this.vy *= slows
    }
    this.vy += free ? 0 : BALL.falls * dt
    const many = Math.max(1, Math.ceil((Math.hypot(this.vx, this.vy) * dt) / BALL.step))
    const was = this.y
    for (let k = 0; k < many; k++) {
      this.moves(dt / many, free)
    }
    if (this.hoop.sees(this, was)) {
      this.folk.cheer(this, 60)
    }
    this.knocks.sees(this)
    this.turn += this.spin * dt
    this.spin *= (free ? 0.9 : 0.8) ** dt
  }

  /* One way after the other, so that a wall only turns the one that meets it. */
  private moves(dt: number, free: boolean): void {
    const { r, gives, floor, rolls, still } = BALL
    const x = this.x + this.vx * dt
    if (fits(x, this.y, r, this.barred)) {
      this.x = x
    } else {
      this.vx *= -gives
      this.spin = -this.spin * 0.6
    }
    const y = this.y + this.vy * dt
    if (fits(this.x, y, r, this.barred)) {
      this.y = y
      return
    }
    const down = this.vy > 0 && !free
    this.vy *= down ? -floor : -gives
    if (down) {
      this.vx *= rolls ** (Math.abs(this.vy) < still ? dt : 0.12)
      this.spin = this.vx * BALL.spins
      this.vy = Math.abs(this.vy) < still ? 0 : this.vy
      if (Math.abs(this.vx) < 1.2) {
        this.vx = 0
      }
    }
  }
}
