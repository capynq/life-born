export const MIN_SPEED = 0.25
export const MAX_SPEED = 8

export class SpeedControl {
  private current: number
  private last: number

  constructor(initial: number) {
    this.current = Math.min(MAX_SPEED, Math.max(0, initial))
    this.last = this.current > 0 ? this.current : 1
  }

  get speed(): number {
    return this.current
  }

  get paused(): boolean {
    return this.current === 0
  }

  get effective(): number {
    return this.current > 0 ? this.current : this.last
  }

  get canSlower(): boolean {
    return this.effective > MIN_SPEED
  }

  get canFaster(): boolean {
    return this.effective < MAX_SPEED
  }

  togglePause(): void {
    if (this.current > 0) {
      this.last = this.current
      this.current = 0
      return
    }
    this.current = this.last
  }

  slower(): void {
    this.setRate(Math.max(MIN_SPEED, this.effective / 2))
  }

  faster(): void {
    this.setRate(Math.min(MAX_SPEED, this.effective * 2))
  }

  private setRate(next: number): void {
    this.current = next
    this.last = next
  }
}
