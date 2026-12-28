import type { World } from '../../system/storySystem'
import { COMES_TO } from '../hints.constants'

/* How he gets on toward the ringed world: he has learned to fly her once he came some of the way, not when her engine has burned. */
export class Comes {
  private to: World | null = null
  /* How far off he began and how near he has come, in its radii. */
  private from = 0
  private least = 0
  /* Seconds since he first flew that he came no nearer. */
  private s = 0
  private flies = false
  /* Seconds since her engine burned, how often he was told, and how long that rests. */
  private out = 0
  private told = 0
  private rests = 0

  /* He flies on and on and does not come there: for a while it is told again how that is done. */
  get astray(): boolean {
    return this.s > COMES_TO.astray
  }

  /* Only while he flies; told so often in vain it rests for longer, and begins again. */
  private goesAstray(dt: number): void {
    this.rests -= dt
    if (this.rests > 0 || !(this.flies || this.astray)) {
      return
    }
    this.s += dt
    if (this.s > COMES_TO.astray + COMES_TO.told) {
      this.s = 0
      this.told = (this.told + 1) % COMES_TO.most
      this.rests = this.told === 0 ? COMES_TO.rests : 0
    }
  }

  /* True at the moment he has got on. */
  step(dt: number, to: World | null, ship: { x: number; y: number }, burns: boolean): boolean {
    if (to === null) {
      this.to = null
      this.s = this.told = this.rests = 0
      this.flies = false
      return false
    }
    const off = Math.hypot(to.x - ship.x, to.y - ship.y) / to.r
    if (to !== this.to) {
      this.to = to
      this.from = this.least = off
      this.s = this.told = this.rests = 0
      this.flies = false
    }
    this.out = burns ? 0 : this.out + dt
    this.flies = burns || (this.flies && this.out < COMES_TO.flies)
    this.goesAstray(dt)
    if (off > this.least - COMES_TO.step) {
      return false
    }
    /* Carried nearer with her engine out is nothing learned. */
    if (!this.flies) {
      return false
    }
    const was = this.least
    const lost = this.astray
    this.least = off
    this.s = this.told = this.rests = 0
    const goal = this.from * COMES_TO.share
    return lost || (was > goal && off <= goal)
  }
}
