import type { GroundKey } from '../hands/finds'
import { placeOn } from '../land/edge/spots'
import type { Cell } from '../land/here'
import { BURNS } from './fire.constants'
import type { Blaze } from './fire'

/* A house that burns where nobody sees it, and its place on one ground of its world. */
interface Far {
  blaze: Blaze
  ground: GroundKey
  at: Cell
}

/* Told of each house that is lost out there. */
type Lost = (ground: GroundKey, at: Cell, blaze: Blaze) => void

/* Houses that burn beyond the ground she is over: each by its time, so that he can fly back and save it. */
export class Away {
  private list: Far[] = []
  /* Years have run past since he last was out here. */
  slept = false

  constructor(private readonly lost: Lost) {}

  add(blaze: Blaze, ground: GroundKey, { col, row }: Cell): void {
    /* Those who carried water to it stay behind with it. */
    this.list.push({ blaze: Object.assign(blaze, { helpers: [] }), ground, at: { col, row } })
  }

  /* Those whose house stands on the ground she comes to now; `here` takes them up again. */
  back(spot: number, here: (blaze: Blaze, at: Cell) => boolean): void {
    this.list = this.list.filter(({ blaze, ground, at }) => !here(blaze, placeOn(ground.spot, at, spot)))
  }

  rest(dt: number): void {
    for (const { blaze } of this.list) {
      blaze.age += dt
    }
    this.falls(({ blaze }) => blaze.age >= BURNS.s)
  }

  /* He sleeps the years away: once for all of them. */
  sleeps(): void {
    if (!this.slept) {
      this.slept = true
      this.leave()
    }
  }

  /* He leaves this world, or sleeps: nobody comes to save them. */
  leave(): void {
    this.falls(() => true)
  }

  private falls(isOver: (k: Far) => boolean): void {
    const over = this.list.filter(isOver)
    this.list = over.length === 0 ? this.list : this.list.filter((k) => !over.includes(k))
    over.forEach(({ blaze, ground, at }) => this.lost(ground, at, blaze))
  }
}
