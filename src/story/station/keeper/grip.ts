import { clamp, smooth } from '../../base/math'
import type { Hurts } from '../../hurt/hurts'
import { HARD } from '../../hurt/hurt.constants'
import type { Box, Plan, Spot } from '../plans/plan'
import { BODY } from '../walk/walk.constants'
import type { Walker } from '../walk/walker'
import type { Out } from './homes.constants'
import type { Space } from './house/space'
import { GRIP } from './keeper.constants'
import type { Mind } from './mind'

/* He by the scruff in its hand, to the door and out of it. That costs him a wound and the way back in for a while, and nothing else. */
export class Grip {
  /* How long it has had him; null when it has not. */
  forS: number | null = null
  /* How long it has been setting him out. */
  private outS: number | null = null
  /* So long the door still stays shut. */
  shutS = 0
  /* Where he was when it got him. */
  private readonly from: Spot = { x: 0, y: 0 }
  /* By which way it set him out last. */
  exit: Out | null = null

  constructor(private readonly space: Space, private readonly plan: Plan, private readonly hurts: Hurts | null) {}

  get has(): boolean {
    return this.forS !== null
  }

  /* It still holds him, and does not just now let him go through the door. */
  get holds(): boolean {
    return this.has && this.outS === null
  }

  /* It can get hold of him where he is. */
  reaches(mind: Mind, { middle: m, inside, body }: Walker): boolean {
    const { shoulder } = mind
    return !this.has && inside && body.mode !== 'lost' && this.space.holds(m) && Math.hypot(m.x - shoulder.x, m.y - 4 - shoulder.y) < GRIP.reach
  }

  takes(walker: Walker): void {
    this.forS = 0
    this.outS = null
    Object.assign(this.from, { x: walker.body.x, y: walker.body.y })
    walker.stop()
    walker.roped = null
  }

  /* It lets go of him where he is. */
  lets(): void {
    this.forS = null
  }

  /* Where it holds him: his soles. */
  private hand({ x, left, shoulder }: Mind): Spot {
    return { x: x + (left ? -GRIP.hangs.x : GRIP.hangs.x), y: shoulder.y + BODY.high - GRIP.hangs.y - 4 }
  }

  /* True when it has just set him down out there. */
  step(dt: number, mind: Mind, walker: Walker): boolean {
    this.shuts(dt, walker)
    if (this.forS === null) {
      return false
    }
    const { exit } = mind
    this.exit = exit
    this.forS += dt
    const hand = this.hand(mind)
    const f = smooth(0, 1, this.forS / GRIP.takes)
    const { from } = this
    let at: Spot = { x: from.x + (hand.x - from.x) * f, y: from.y + (hand.y - from.y) * f }
    if (this.outS !== null || (mind.atDoor && f >= 1) || this.forS > GRIP.most) {
      this.outS = (this.outS ?? 0) + dt
      at = along([hand, ...exit.way], smooth(0, 1, this.outS / GRIP.out))
    }
    Object.assign(walker.body, { mode: 'air', x: at.x, y: at.y, vx: 0, vy: 0, edge: NaN, bare: false })
    walker.right(dt)
    if (this.outS === null || this.outS < GRIP.out) {
      return false
    }
    this.forS = this.outS = null
    this.shutS = GRIP.shut
    const { x, y } = exit.to ?? this.plan.wayOut
    walker.put(x, y)
    this.hurts?.struck('grip', HARD.grip)
    return true
  }

  /* How far the door is shut, 0 to 1. */
  get shut(): number {
    return clamp(this.shutS / GRIP.slides) * clamp((GRIP.shut - this.shutS) / GRIP.slides)
  }

  /* It opens again by itself; and it is never shut on anybody who is in it or behind it. */
  private shuts(dt: number, walker: Walker): void {
    if (this.shutS <= 0 || this.exit === null) {
      return
    }
    this.shutS = Math.max(0, this.shutS - dt)
    const { body } = walker
    const { door, lid } = this.exit
    if (lid === true) {
      this.lids(door, walker)
      return
    }
    if (body.x > door.x1 || walker.inside) {
      this.shutS = body.x > door.x0 + BODY.half ? 0 : this.shutS
    }
    const edge = door.x0 - BODY.half - 1
    if (this.shutS > 0 && body.x > edge && body.y > door.y0 && body.y - BODY.high < door.y1) {
      body.x = edge
      body.vx = Math.min(0, body.vx)
      walker.stop()
      walker.refuse(door.x0)
    }
  }

  /* The same for one that lies over a shaft. */
  private lids(door: Box, walker: Walker): void {
    const { body } = walker
    const over = Math.abs(body.x - (door.x0 + door.x1) / 2) < (door.x1 - door.x0) / 2 + BODY.half
    if (walker.inside || (over && body.y > door.y0 + BODY.half)) {
      this.shutS = 0
    } else if (over && body.y > door.y0 - 1 && body.y - BODY.high < door.y1) {
      body.y = door.y0 - 1
      body.vy = Math.min(0, body.vy)
    }
  }
}

/* So far along a way. */
function along(way: readonly Spot[], f: number): Spot {
  const k = Math.min(way.length - 2, Math.floor(f * (way.length - 1)))
  const g = f * (way.length - 1) - k
  return { x: way[k].x + (way[k + 1].x - way[k].x) * g, y: way[k].y + (way[k + 1].y - way[k].y) * g }
}
