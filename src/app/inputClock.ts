const INPUT_EVENTS = ['keydown', 'pointerdown', 'pointermove', 'wheel', 'touchstart'] as const

/* When the player last did anything, in seconds. The camera's own touch time is no stand-in: a default framing that follows the box moves the camera every tick. */
export class InputClock {
  private last: number

  constructor(
    target: Pick<Window, 'addEventListener'>,
    private readonly now: () => number,
  ) {
    this.last = now()
    for (const type of INPUT_EVENTS) {
      target.addEventListener(
        type,
        () => {
          this.last = this.now()
        },
        { capture: true, passive: true },
      )
    }
  }

  get lastSeconds(): number {
    return this.last / 1000
  }
}
