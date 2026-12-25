import { CATCH, OWN } from './belt.constants'
import type { Great } from './family'

/* Where she comes to rest beside a rock: always on her own side of it. */
export class Mouth {
  constructor(private readonly g: Great, private readonly ship: { x: number; y: number }) {}

  private get way(): number {
    return Math.atan2(this.ship.y - this.g.y, this.ship.x - this.g.x)
  }

  private get far(): number {
    return this.g.line.reach(this.way - this.g.turn) / OWN + CATCH.rests
  }

  get x(): number {
    return this.g.x + Math.cos(this.way) * this.far
  }

  get y(): number {
    return this.g.y + Math.sin(this.way) * this.far
  }
}
