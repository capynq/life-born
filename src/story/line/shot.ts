import { SHOT, WINDS } from './line.constants'

interface Spot { x: number; y: number }

export type Reel = 'rests' | 'flies' | 'bites' | 'holds' | 'winds'

/* The hook and its reel: it flies out, bites or misses, holds as long as the key is down, and is wound in again. It knows nothing of what it bites. */
export class Shot {
  is: Reel = 'rests'
  /* Where the hook is, while it is out. */
  readonly tip = { x: 0, y: 0 }
  /* How much of the rope is wound up and ready, 0 to 1. */
  full = 1
  /* A press that came too early: it clicks. */
  clicks = 0
  /* Which way the hook looks. */
  way = 0
  private for = 0
  private lasts: number = WINDS.hit
  private readonly to = { x: 0, y: 0 }
  private hits = false

  get ready(): boolean {
    return this.is === 'rests'
  }

  /* The hook is somewhere out there. */
  get out(): boolean {
    return this.goes || this.home > 0
  }

  /* The key that shot it is still down for it: it flies, bites or holds. */
  get goes(): boolean {
    return this.is === 'flies' || this.is === 'bites' || this.is === 'holds'
  }

  /* How far it still is on its way home, 1 to 0. */
  get home(): number {
    return this.is === 'winds' ? Math.max(0, 1 - this.for / (this.lasts * 0.55)) : 0
  }

  /* False when the reel is not wound yet. `hits`: there is something it will bite. */
  fire(from: Spot, to: Spot, hits: boolean): boolean {
    if (!this.ready) {
      if (this.is === 'winds') {
        this.click()
      }
      return false
    }
    this.is = 'flies'
    this.for = 0
    this.full = 0
    this.hits = hits
    Object.assign(this.tip, from)
    this.aims(to)
    return true
  }

  /* It was asked for and nothing comes of it. */
  click(): void {
    this.clicks = WINDS.click
  }

  /* What it flies at may move. */
  aims({ x, y }: Spot): void {
    this.to.x = x
    this.to.y = y
  }

  /* The key is up, or the rope lets go: it comes home from wherever it is, and one that has not bitten yet bites no more. */
  loose(): void {
    if (this.goes) {
      this.wind(WINDS.hit)
    }
  }

  /* Something else has him: whatever is out comes home, and the reel winds at its own pace. */
  back(): void {
    if (this.goes) {
      this.wind(this.is === 'holds' ? WINDS.hit : WINDS.miss)
    }
  }

  /* It was out there already, and comes home from there. */
  winds({ x, y }: Spot): void {
    Object.assign(this.tip, { x, y })
    this.full = 0
    this.wind(WINDS.miss)
  }

  private wind(s: number): void {
    this.is = 'winds'
    this.for = 0
    this.lasts = s
  }

  /* `hand`: where the rope begins. True in the one step in which it has bitten. */
  step(dt: number, hand: Spot): boolean {
    this.for += dt
    this.clicks = Math.max(0, this.clicks - dt)
    const { tip, to } = this
    if (this.is === 'flies') {
      const [dx, dy] = [to.x - tip.x, to.y - tip.y]
      const d = Math.hypot(dx, dy)
      const far = SHOT.pace * dt
      this.way = d > 0.5 ? Math.atan2(dy, dx) : this.way
      if (d > far) {
        tip.x += (dx / d) * far
        tip.y += (dy / d) * far
        return false
      }
      Object.assign(tip, to)
      if (this.hits) {
        this.is = 'bites'
        this.for = 0
        return false
      }
      this.wind(WINDS.miss)
      return false
    }
    if (this.is === 'bites') {
      if (this.for < SHOT.biteS) {
        return false
      }
      this.is = 'holds'
      this.for = 0
      return true
    }
    if (this.is === 'winds') {
      this.full = Math.min(1, this.for / this.lasts)
      const [dx, dy] = [hand.x - tip.x, hand.y - tip.y]
      const d = Math.hypot(dx, dy) || 1
      const go = Math.min(d, Math.max(SHOT.home, d / Math.max(dt, this.lasts * 0.5 - this.for)) * dt)
      tip.x += (dx / d) * go
      tip.y += (dy / d) * go
      if (this.full >= 1) {
        this.is = 'rests'
      }
    }
    return false
  }

  rest(): void {
    this.is = 'rests'
    this.full = 1
    this.clicks = 0
  }
}
