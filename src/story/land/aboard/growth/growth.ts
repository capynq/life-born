import { ORDERS } from '../ages/ages.constants'

/* How far what comes over the land has come. It only runs while the sim says that it is there. */
export abstract class Growth {
  /* The stage at each of the orders, and whether the land there is its own yet. */
  readonly stage = new Uint8Array(ORDERS)
  readonly lives = new Uint8Array(ORDERS)
  /* 0 not begun to 1 all there. */
  front = 0

  /* `share` 1: it stood there before. */
  constructor(share: number) {
    this.front = share
  }

  get grown(): boolean {
    return this.front >= 1
  }

  /* `old` is how long a sleep has lasted, 0 to 1. */
  abstract step(dt: number, asleep: boolean, old: number): void
}
