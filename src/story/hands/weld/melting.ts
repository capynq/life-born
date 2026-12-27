import type { Blow, Target } from '../../force/force'
import type { Cell } from '../../land/here'
import type { Seam, Spot } from './seam'
import type { Torch } from './torch'

export interface Flame {
  seam: Seam
  x: number
  y: number
  hot: boolean
  mouse: boolean
  /* Where the hand was last, and how many seconds more it leads. */
  hand: Spot
  led: number
}

/* A seam of her hull, as it answers heat. */
export class Melting implements Target {
  /* Welding is what a press on a seam has always been. */
  readonly atOnce = true
  readonly either = true
  flame: Flame | null = null

  constructor(private readonly torch: Torch, readonly seam: Seam, readonly stand: Cell, readonly off: number) {}

  get at(): Cell {
    return this.stand
  }

  near(): boolean {
    return this.torch.near(this.seam)
  }

  begin({ lead }: Blow): void {
    this.flame = lead === undefined ? null : this.torch.kindle(this.seam, lead)
  }

  hit({ lead }: Blow, dt: number): void {
    if (this.flame !== null && lead !== undefined) {
      this.torch.burn(this.flame, lead, dt)
    }
  }

  over(): boolean {
    return this.seam.left === 0
  }
}
