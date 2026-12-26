/* The pointer where it lay when a key asked: it asks for nothing itself until it is moved. */
export class Resting {
  private at: { mx: number; my: number } | null = null

  hold({ mx, my }: { mx: number; my: number }): void {
    this.at = { mx, my }
  }

  rests({ mx, my }: { mx: number; my: number }): boolean {
    if (this.at !== null && Math.abs(mx - this.at.mx) + Math.abs(my - this.at.my) > 1) {
      this.at = null
    }
    return this.at !== null
  }
}
