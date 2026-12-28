import { clamp, smooth } from '../base/math'
import type { Screen } from '../base/screen'
import type { Body } from '../hints/near/clear'
import { Still } from '../base/still'
import { Stage } from '../hints/film/stage'
import { keyOf, OPEN, type Told } from '../rounds/told'
import { paintSign, paintUnder, SIGN } from './sign'
import { CLOUD, paintCloud, STAGE } from './thought/cloud'
import { SCENES } from './thought/scenes'
import { PLACE, THINKS, UNDER } from './wish.constants'
import { presses, type WishId } from './wishes'

interface Spot { x: number; y: number }

/* The moment of the two pictures in which they stand still. */
const POSE = 0.8
const MARKS = 4

/* What is shown: the wish, where its first picture sends him, and how strong it is. */
interface Sign {
  id: WishId
  goes: WishId
  a: number
  /* How far it is on its way to its place, how much of her is not whole, and how far its joy has come. */
  flies: number
  left: number
  glad: number
  /* What its first picture shows is done. */
  half: boolean
}

/* His wish as one sees it: the thought by him, its sign in its place, and beneath that one the wish that waits. */
export class Shows {
  private readonly goal = new Stage(STAGE)
  private readonly gain = new Stage(STAGE)
  private readonly still = new Still()
  private readonly waits = [new Stage(STAGE), new Stage(STAGE)] as const
  private readonly laid = new Still()
  private posed: WishId | null = null
  private told: Told = OPEN
  private under: WishId | null = null
  /* The wish whose pictures move in the cloud, and the beat they were painted at last: one of the two at each. */
  private moves: WishId | null = null
  private beat = 0
  private last: Spot = { x: 0, y: 0 }

  constructor(private readonly calm: boolean) {}

  /* Its pictures have become others. */
  again(): void {
    this.posed = this.moves = null
  }

  /* What the last look told: it stands in the picture of a look. */
  tells(told: Told): void {
    if (keyOf(told) !== keyOf(this.told)) {
      this.told = told
      this.posed = null
    }
  }

  /* A point of the picture is on the sign in its place. */
  over(p: Pick<Screen, 'w' | 'h'>, x: number, y: number): boolean {
    const at = this.placeOf(p)
    return Math.abs(x - at.x) < STAGE.w + PLACE.room && Math.abs(y - at.y) < STAGE.h / 2 + PLACE.room
  }

  private placeOf(p: Pick<Screen, 'w' | 'h'>): Spot {
    return { x: PLACE.x, y: p.h - (p.w < PLACE.narrow ? PLACE.over : PLACE.y) }
  }

  /* The cloud, while it is the one that was painted last. */
  get cloudy(): Body | null {
    const { last: { x, y }, moves } = this
    return moves === null ? null : { x, y: y + CLOUD.h, half: CLOUD.w, high: CLOUD.h * 2 }
  }

  beneath(p: Screen, id: WishId, a: number): void {
    if (a < 0.03) {
      return
    }
    const [goal, gain] = this.waits
    if (this.under !== id) {
      this.under = id
      this.poses(id, id, goal, gain)
    }
    const at = this.placeOf(p)
    const [x, y, share] = [at.x + UNDER.x, at.y + UNDER.y, Math.round(a * 16) / 16 * UNDER.a]
    this.laid.paint(p, `${id}|${x}|${y}|${share}`, [y - SIGN.high, y + SIGN.high], (s) => paintUnder(s, [goal.s, gain.s], x, y, share))
  }

  sign(p: Screen, { id, goes, a: share, flies, left, glad: joy, half }: Sign): void {
    const a = Math.round(clamp(share) * 32) / 32 * PLACE.dim
    if (a < 0.03) {
      return
    }
    const way = smooth(0, 1, flies)
    const { last } = this
    const at = this.placeOf(p)
    const x = Math.round(last.x + (at.x - last.x) * way)
    const y = Math.round(last.y + (at.y - last.y) * way)
    const glad = Math.round(joy * 30) / 30
    if (this.posed !== id) {
      this.posed = id
      this.moves = null
      this.poses(goes, id, this.goal, this.gain)
    }
    const shown = { pics: [this.goal.s, this.gain.s] as const, x, y, a, marks: id === 'mend' ? { all: MARKS, left } : null, glad, hard: presses(id), half, calm: this.calm }
    this.still.paint(p, `${id}|${goes}|${x}|${y}|${a}|${left}|${glad}|${half}|${keyOf(this.told)}`, [y - SIGN.high, y + SIGN.high], (s) => paintSign(s, shown))
  }

  /* The two pictures as they stand in its place. */
  private poses(goes: WishId, id: WishId, goal: Stage, gain: Stage): void {
    goal.keys = null
    gain.told = this.told
    goal.set(POSE, 0, [0, 1])
    gain.set(POSE, 0, [0, 1])
    SCENES[goes][0](goal)
    SCENES[id][1](gain)
  }

  /* `him`: the head of him who thinks, or she, in the picture; `half`: how far that reaches up and down; `thinks`: seconds since it came; `t`: the time that goes on. */
  cloud(p: Screen, { id, goes, byKeys }: Pick<Sign, 'id' | 'goes'> & { byKeys: boolean }, him: Spot & { half: number }, thinks: number, t: number): void {
    const { goal, gain, calm } = this
    const first = this.moves !== id
    const beat = Math.floor(t * THINKS.beats)
    goal.keys = { byKeys, calm }
    gain.told = OPEN
    this.posed = null
    this.moves = id
    const a = smooth(0, THINKS.fades, thinks) * smooth(THINKS.s, THINKS.s - THINKS.fades, thinks)
    const [f, g] = calm ? [POSE, POSE] : [clamp(thinks / (THINKS.s * 0.6)), clamp((thinks - THINKS.next) / (THINKS.s * 0.6))]
    if (first || (beat !== this.beat && beat % 2 === 0)) {
      goal.set(f, t, [0, 1])
      SCENES[goes][0](goal)
    }
    /* For calm eyes no beat goes on: both are painted as it comes. */
    if ((first && calm) || (beat !== this.beat && beat % 2 === 1)) {
      gain.set(g, t, [0, 1])
      SCENES[id][1](gain)
    }
    this.beat = beat
    const hard = presses(id)
    const shakes = hard && !calm ? Math.floor(t * THINKS.trembles) % 2 : 0
    const x = clamp(him.x, CLOUD.w + THINKS.side, p.w - CLOUD.w - THINKS.side) + shakes
    const above = him.y - him.half - THINKS.over - CLOUD.h
    const over = above > THINKS.top + CLOUD.h * 0.6
    const y = over ? Math.max(above, THINKS.top + CLOUD.h) : Math.min(him.y + him.half + THINKS.over + CLOUD.h, p.h - THINKS.foot - CLOUD.h)
    this.last = { x, y }
    paintCloud(p, [goal.s, gain.s], { x, y }, { x: him.x, y: him.y + (over ? -him.half : him.half) }, calm ? Math.round(a) : a, calm ? 1 : smooth(THINKS.next - 0.4, THINKS.next, thinks), hard)
  }
}
