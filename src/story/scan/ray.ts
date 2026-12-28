import { clamp, mix, smooth, turnTo, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { Soft } from '../base/soft'
import { castTo } from '../flight/point/cast'
import { NEARBY } from '../flight/point/pointing.constants'
import { paintBeyond } from '../flight/point/paintBeyond'
import { ROUND_HOLO } from '../grow/grow.constants'
import { paintBow, paintPlaceOf } from '../grow/sockets'
import { Models } from './holo/models'
import { paintHolo } from './holo/paintHolo'
import { Letters } from './letters'
import { paintBeam, paintDone, paintFan, paintRead, paintShade, paintSign } from './paintScan'
import { pick, type Look, type Sight } from './pick'
import { DONE, GLASS, partOf, SIZE } from './scan.constants'

/* The light goes no wider than this, and so far where it finds nothing. */
const FAN = { most: 26, none: 20, far: 84, part: 0.62 } as const
const EDGE = { side: 50, top: 46, foot: 42 } as const
const SIGN = 13
/* How often in a second it looks for what lies beyond its light. */
const ASKS = 10

export interface Spot {
  x: number
  y: number
}

/* From the measure the sights are given in to the cells of the picture. */
export interface Onto {
  x(v: number): number
  y(v: number): number
  /* How many cells of the picture one of theirs is. */
  z?: number
}

/* The scanner's light, on the ground and in space: held up it takes the one thing looked at and shows it as a drawing. */
export class Ray {
  /* Up while it is held. */
  readonly up = new Soft(0, 14)
  readonly models = new Models()
  readonly letters = new Letters()
  sight: Sight | null = null
  near: readonly Sight[] = []
  /* Seconds it has lain on what it has now. */
  age = 0
  t = 0
  private look: Look | null = null
  private beyond = false
  private readonly x = new Soft(0, 12)
  private readonly y = new Soft(0, 12)
  private readonly a = new Soft(0, 16)
  private readonly long = new Soft(0, 12)
  private readonly half = new Soft(0, 12)

  constructor(private readonly onto: Onto) {}

  /* `look`: where one looks, null while it is down; `near` finds what is there. True while it is held. */
  step(dt: number, look: Look | null, near: (look: Look) => readonly Sight[]): boolean {
    this.t += dt
    const up = this.up.step(look === null ? 0 : 1, dt)
    if (look === null) {
      this.sight = null
      this.near = []
      this.beyond = false
      if (up < 0.03) {
        this.look = null
      }
      return false
    }
    const first = this.look === null
    this.look = look
    this.near = near(look)
    this.take(pick(look, this.near, this.sight?.id ?? ''), dt)
    if (first || Math.floor(this.t * ASKS) !== Math.floor((this.t - dt) * ASKS)) {
      this.beyond = this.reads(look, near)
    }
    this.aim(dt, look, first)
    return true
  }

  /* Something that can be read lies by a pointer beyond the light. */
  private reads(l: Look, near: (look: Look) => readonly Sight[]): boolean {
    const { aim } = l
    return aim !== null && this.sight === null && Math.hypot(aim.x - l.x, aim.y - l.y) > l.reach && pick(l, near({ ...l, x: aim.x, y: aim.y, reach: NEARBY.reads }), '') !== null
  }

  private take(to: Sight | null, dt: number): void {
    if (to?.id === this.sight?.id) {
      this.age += dt
    } else {
      this.age = 0
      if (to !== null) {
        this.x.put(to.x)
        this.y.put(to.y)
      }
    }
    this.sight = to
  }

  private aim(dt: number, l: Look, first: boolean): void {
    const { sight } = this
    const to = sight ?? l.aim
    const dir = to === null ? l.dir : Math.atan2(to.y - l.y, to.x - l.x)
    if (first) {
      this.a.put(dir)
      this.long.put(8)
    }
    this.a.step(this.a.x + turnTo(this.a.x, dir), dt)
    this.long.step(sight === null ? Math.min(l.reach * FAN.part, FAN.far) : Math.hypot(sight.x - l.x, sight.y - l.y), dt)
    this.half.step(sight === null ? FAN.none : Math.min(FAN.most, (sight.rx + sight.ry) / 2 + 1), dt)
    if (sight !== null) {
      this.x.step(sight.x, dt)
      this.y.step(sight.y, dt)
    }
  }

  /* Where the light ends on the way to what can be read by a pointer that lies too far; null where nothing is there or it is within the light. */
  get end(): Spot | null {
    const { look } = this
    return look?.aim == null || !this.beyond ? null : castTo(look, look.aim, 0, look.reach)
  }

  /* `hand`: where on the picture it begins. */
  short(p: Screen, hand: Spot): void {
    const { end, onto } = this
    if (end !== null) {
      paintBeyond(p, hand, { x: onto.x(end.x), y: onto.y(end.y) })
    }
  }

  get ink(): RGB {
    return this.sight?.c ?? GLASS
  }

  /* The light itself and the lines it lays round the thing. `hand`: where on the picture it begins. */
  shine(p: Screen, hand: Spot): void {
    const { sight, look, onto } = this
    const up = this.up.x
    if (look === null) {
      return
    }
    if (up > 0.03) {
      paintFan(p, { ...hand, a: this.a.x, long: this.long.x, half: this.half.x, on: sight !== null }, this.ink, up * (sight === null ? 0.55 : 1), this.t)
    }
    if (sight !== null) {
      paintRead(p, sight, onto.x(sight.x), onto.y(sight.y), this.age, up)
    }
  }

  /* Over the thing, or beside it where the picture ends, and never before the one who looks. */
  private place(p: Screen, s: Sight, hand: Spot, onto: Onto): Spot {
    const z = onto.z ?? 1
    const x = onto.x(this.x.x)
    const y = onto.y(this.y.x)
    const inside = (v: number): number => clamp(v, EDGE.side, p.w - EDGE.side)
    const at = { x: inside(x), y: Math.min(y - s.ry * z, s.top === undefined ? Infinity : onto.y(s.top)) - SIZE.thing - 15 }
    if (at.y < EDGE.top && s.top !== undefined) {
      at.y = y - s.ry * z - SIZE.thing - 15
    }
    if (at.y < EDGE.top) {
      at.x = inside(x + (x > p.w / 2 ? -1 : 1) * (s.rx * z + 40))
      at.y = Math.max(EDGE.top, y)
    }
    if (Math.abs(at.x - hand.x) < 34 && Math.abs(at.y - hand.y) < 40 && y > hand.y) {
      at.x = inside(hand.x + (x >= hand.x ? 1 : -1) * 46)
    }
    at.y = Math.min(at.y, p.h - EDGE.foot)
    return at
  }

  /* The drawing, the gauge the thing would fill and its word; `onto`: the picture they are shown in. */
  show(p: Screen, hand: Spot, onto: Onto = this.onto): void {
    const { letters, t, age, sight: s, look } = this
    if (s === null || look === null) {
      return
    }
    const gone = s.rounds === true ? clamp((age - partOf(s)) / DONE.s) : 0
    const show = smooth(0.12, 0.62, age) * this.up.x * (1 - gone)
    if (gone === 1) {
      return
    }
    const { x, y } = this.place(p, s, hand, onto)
    paintBeam(p, { x0: onto.x(this.x.x), y0: onto.y(this.y.x) - s.ry * 0.4 * (onto.z ?? 1), x1: x, y1: y + SIZE.thing * 0.8, wide: 9 }, s.c, show)
    paintHolo(p, this.models.of(s.model, s.seed), s.c, { x, y, size: SIZE.thing, turn: t * 0.85, tilt: s.model === 'plate' ? 0.62 : 0.34, show, t })
    const say = clamp((age - 0.5) / 0.28) * (1 - gone)
    if (s.sockets !== undefined && say > 0) {
      paintBow(p, s.sockets, { x, y, r: ROUND_HOLO.r }, say)
      paintPlaceOf(p, s.sockets, x + (x > p.w / 2 ? -1 : 1) * ROUND_HOLO.piece, y, t, say)
    }
    const done = s.rounds === true ? 0 : clamp((age - partOf(s)) / DONE.s)
    if (done > 0) {
      const wide = s.word === '' ? -DONE.rows[0].length / 2 : (letters.wide(s.word) + (s.use === undefined ? 0 : SIGN)) / 2 + DONE.gap
      paintDone(p, Math.round(x + wide), Math.round(y - SIZE.thing - 14), done)
    }
    if (say > 0 && s.word !== '') {
      const { use } = s
      const sign = use === undefined ? 0 : SIGN
      const x0 = x - (letters.wide(s.word) + sign) / 2
      const y0 = y - SIZE.thing - 15
      if (s.top !== undefined) {
        paintShade(p, x, y0 + 5, letters.wide(s.word) / 2 + sign + 6, say)
      }
      letters.paint(p, s.word, x0 + sign, y0, [mix(s.c[0], 255, 0.45), mix(s.c[1], 255, 0.45), mix(s.c[2], 255, 0.45)], say)
      if (use !== undefined) {
        paintSign(p, use, x0, y0)
      }
    }
  }
}
