/* A soft follower: a spring that never swings past its goal, `eager` how fast it goes. */
export class Soft {
  v = 0

  constructor(
    public x: number,
    private readonly eager: number,
  ) {}

  step(to: number, dt: number): number {
    const w = this.eager
    const fade = Math.exp(-w * dt)
    const away = this.x - to
    const pull = (this.v + w * away) * dt
    this.v = (this.v - w * pull) * fade
    this.x = to + (away + pull) * fade
    return this.x
  }

  /* Stand at a value at once. */
  put(x: number): void {
    this.x = x
    this.v = 0
  }
}
