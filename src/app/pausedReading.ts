/* A displayed clock that holds still while the game is paused. The worker finishes the steps already in flight after the pause command, so the latest frame can read a fraction of a game-second later than the HUD showed when the player pressed pause; the reading latches at the last value shown while running and lets go on resume. A page that starts paused has shown nothing yet, so it reads through. */
export class PausedReading {
  private shown: number | null = null
  private held: number | null = null

  read(paused: boolean, raw: number): number {
    if (!paused) {
      this.held = null
      this.shown = raw
      return raw
    }
    if (this.held === null && this.shown !== null) {
      this.held = this.shown
    }
    return this.held ?? raw
  }
}
