/* Counts out things at a steady rate, whatever the step: `take` says how many are due, `n` numbers them. */
export class Pour {
  n = 0
  private due = 0

  take(dt: number, rate: number): number {
    this.due += dt * rate
    const whole = Math.floor(this.due)
    this.due -= whole
    return whole
  }
}
