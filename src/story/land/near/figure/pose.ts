import { clamp, hash, mix, smooth, turnTo } from '../../../base/math'
import { FALLS, RISES } from '../../../leap/leap.constants'
import type { Pilot, Tells } from '../../pilot/pilot'
import { NAY } from '../../pilot/pilot.constants'
import { EASE, GAIT } from './figure.constants'

/* What he does with one hand: where it is, in cells from between his boots, and whether a flame is in it or it is the palm that pushes. */
export interface Hold {
  x: number
  up: number
  flame: boolean
  palm: boolean
}

/* What is not in him from one picture to the next: how he turns, falls into step and stretches an arm, a little later than he is told to. */
export class Pose {
  yaw = Math.PI / 2
  head = 0
  /* 0 standing, 1 in full stride, and where in the stride. */
  going = 0
  phase = 0
  breath = 0
  bend = 0
  spent = 0
  up = 0
  reach = 0
  /* How far the hand that says something is there, and what it says. */
  says = 0
  tells: Tells = 'sight'
  readonly hold: Hold = { x: 0, up: 0, flame: false, palm: false }
  /* In the air: his knees up, his legs trailing. */
  tuck = 0
  trail = 0
  private was = 0

  step(q: Pilot, t: number, hold: Hold | null): void {
    const past = t - this.was
    const dt = past < 0 || past > 0.5 ? 1 : past
    this.was = t
    const to = (now: number, goal: number, eager: number): number => mix(now, goal, 1 - Math.exp(-dt * eager))
    this.yaw += turnTo(this.yaw, wayOf(q)) * (1 - Math.exp(-dt * EASE.turn))
    this.going = to(this.going, !q.sits && (q.gait > 0 || q.climb > 0) ? 1 : 0, GAIT.eager)
    if (q.gait > 0) {
      this.phase = q.gait
    }
    this.breath = Math.sin(t * EASE.breath) * (1 - q.fog) + (q.heave - 0.5) * 2 * q.fog
    this.bend = to(this.bend, Math.max(q.bend, 0.6 * (q.hurts?.flinch ?? 0)), 14)
    this.spent = to(this.spent, q.spent || q.down > 0 ? 1 : 0, 9)
    this.up = to(this.up, q.arms || q.suit?.spread === true ? 1 : 0, 12)
    this.reach = to(this.reach, hold === null ? 0 : 1, 14)
    this.says = to(this.says, q.tells === null ? 0 : q.telling, 14)
    this.tells = q.tells ?? this.tells
    if (hold !== null) {
      Object.assign(this.hold, hold)
    }
    this.tuck = to(this.tuck, q.aloft && q.lift <= RISES && q.lift > FALLS ? 1 : 0, 10)
    this.trail = to(this.trail, q.aloft ? clamp(q.lift, -1, 1) : 0, 10)
    this.head = to(this.head, this.looks(q, t), 7)
  }

  /* Where his head turns to: from side to side for a no, and now and then somewhere when he stands. */
  private looks(q: Pilot, t: number): number {
    if (q.nay > 0) {
      return Math.sin((q.nay / NAY.s) * NAY.turns * Math.PI) * 1.1
    }
    const k = Math.floor(t / EASE.every)
    return q.gait > 0 || this.reach > 0.5 || this.says > 0.2 || hash(k, 5) < 0.45 ? 0 : (hash(k, 6) * 2 - 1) * EASE.looks * smooth(0, 0.2, (t / EASE.every) % 1)
  }
}

/* The way he looks; where he was only told which side of him is seen, that one. */
function wayOf({ face, left, look }: Pilot): number {
  const side = face === 'side' ? (left ? Math.PI : 0) : face === 'front' ? Math.PI / 2 : -Math.PI / 2
  return Math.abs(turnTo(side, look)) < 1.1 ? look : side
}
