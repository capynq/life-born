import { clamp, turnTo } from '../../base/math'
import type { StorySystem, World } from '../../system/storySystem'
import type { Ship, Wish } from '../ship'
import { BEGINS, COLD } from './first.constants'
import { clearer, firstSide, offOf } from './firstWay'

/* She lies off her first world, her nose on it, and goes with it until her engine first pushes. */
export class Lies {
  private at: { system: StorySystem; world: World; side: number; way: number } | null = null

  begin(system: StorySystem, world: World, s: Ship): void {
    this.at = { system, world, side: firstSide(system, world), way: 0 }
    s.heading = this.at.side + Math.PI
    s.turn = 0
    this.pins(s)
  }

  end(): void {
    this.at = null
  }

  private pins(s: Ship): void {
    if (this.at !== null) {
      const { world, side } = this.at
      const off = offOf(world)
      Object.assign(s, { x: world.x + Math.cos(side) * off, y: world.y + Math.sin(side) * off, vx: world.vx, vy: world.vy })
    }
  }

  /* `cold`: a key only shakes her, and let go her nose swings back. */
  step(dt: number, s: Ship, w: Wish, cold: boolean): void {
    const { at } = this
    if (at === null) {
      return
    }
    if (w.px !== 0 || w.py !== 0 || w.drift || w.nose !== null) {
      this.at = null
      return
    }
    const { system, world } = at
    at.way += (clearer(system, world, at.side) - at.way) * Math.min(1, dt * 2)
    const slides = at.way * BEGINS.slides * dt
    at.side += slides
    s.heading += slides
    this.pins(s)
    if (cold) {
      const nose = at.side + Math.PI
      const off = clamp(turnTo(nose, s.heading), -COLD.most, COLD.most)
      s.heading = nose + (w.turn === 0 ? off * Math.exp(-dt * COLD.back) : off)
    }
  }
}
