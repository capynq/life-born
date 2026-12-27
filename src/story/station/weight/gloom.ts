import { clamp, hash, mix, smooth } from '../../base/math'
import type { Screen } from '../../base/screen'
import { shine } from '../look/lights'
import { inBox } from '../plans/plan'
import type { Drawn } from '../view/sprites'
import type { Laid } from '../view/sheets'
import type { Walker } from '../walk/walker'
import { FLUTTERS, GLOOM } from './seen.constants'
import type { Dim } from './weight.constants'

/* How its lamp burns at a time: dark, dim, or stuttering, one after another as it comes. */
export function burns(t: number, calm: boolean): number {
  if (calm) {
    return GLOOM.calm
  }
  const mood = Math.floor(t / GLOOM.moodS)
  const now = hash(mood, 41)
  return now < GLOOM.dark ? 0 : now < GLOOM.dim ? GLOOM.low : mix(stutters(t * GLOOM.beats, mood), stutters(t * GLOOM.beats + 1, mood), smooth(0, 1, (t * GLOOM.beats) % 1))
}

const stutters = (beat: number, mood: number): number => (hash(Math.floor(beat), 43 + mood) > 0.5 ? GLOOM.high : GLOOM.low * 0.4)

/* The rooms of a dead station that keep nothing of his light: what his lamp leaves is dark again. */
export class Gloom {
  /* What comes down through his beam just now, for whoever paints. */
  readonly flutters: { is: Drawn; x: number; y: number; turn: number } = { is: FLUTTERS.is, x: 0, y: NaN, turn: 0 }
  private from = 0
  private dueS: number = FLUTTERS.everyS / 3
  private fallS = 0

  constructor(private readonly laid: Laid) {}

  private get dims(): readonly Dim[] {
    return this.laid.plan.gloom ?? []
  }

  private dimOf(x: number, y: number): Dim | undefined {
    return this.dims.find((k) => inBox(k.room, x, y))
  }

  has(x: number, y: number): boolean {
    return this.dimOf(x, y) !== undefined
  }

  step(dt: number, { middle: { x, y }, left }: Pick<Walker, 'middle' | 'left'>, calm: boolean): void {
    const { flutters } = this
    const room = calm ? undefined : this.dimOf(x, y)?.room
    if (room === undefined) {
      return
    }
    this.dueS -= dt
    if (this.dueS <= 0) {
      this.dueS = FLUTTERS.everyS
      this.fallS = 0
      this.from = clamp(x + (left ? -1 : 1) * FLUTTERS.ahead, room.x0 + 20, room.x1 - 20)
      flutters.y = room.y0 + 4
    }
    this.fallS += dt
    const sway = this.fallS * FLUTTERS.slow
    flutters.x = this.from + Math.sin(sway) * FLUTTERS.sways
    flutters.y = flutters.y + FLUTTERS.r < room.y1 - 1 ? flutters.y + FLUTTERS.sinks * dt * (0.7 + 0.5 * Math.cos(sway * 2)) : NaN
    flutters.turn = Math.cos(sway) * 0.9
  }

  /* No light of the last picture stays. */
  forgets(): void {
    const { laid: { seen, plan: { box } } } = this
    for (const { room: { x0, y0, x1, y1 } } of this.dims) {
      for (let y = y0; y < y1; y++) {
        const o = (y - box.top) * box.w - box.left
        seen.fill(0, o + x0, o + x1)
      }
    }
  }

  /* The lamps on their walls. */
  lamp(s: Screen, X: number, Y: number, open: number, { t, calm, burns: much }: { t: number; calm: boolean; burns: number }): void {
    const { laid } = this
    const a = burns(t, calm) * open * much
    for (const { lamp } of a <= 0 ? [] : this.dims) {
      if (lamp === undefined) {
        continue
      }
      const { x, y } = lamp
      shine(s, laid.rooms, X, Y, { x, y, z: GLOOM.z, r: GLOOM.r, c: GLOOM.c, a }, null, laid.seen)
      s.glow(X + x, Y + y, GLOOM.glow, GLOOM.c, 0.5 * a, 5)
      s.ink(X + x, Y + y, GLOOM.c, clamp(a + 0.2))
      s.ink(X + x - 1, Y + y, GLOOM.c, clamp(a))
    }
  }
}
