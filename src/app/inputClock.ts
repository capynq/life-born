const INPUT_EVENTS = ['keydown', 'pointerdown', 'pointermove', 'wheel', 'touchstart'] as const

/* When the player last did anything, in seconds. The camera's own touch time is no stand-in: a default framing that follows the box moves the camera every tick. */
export class InputClock {
  private last: number
  private lastCamera: number

  constructor(
    target: Pick<Window, 'addEventListener'>,
    private readonly now: () => number,
  ) {
    this.last = now()
    this.lastCamera = this.last
    for (const type of INPUT_EVENTS) {
      target.addEventListener(
        type,
        () => {
          this.last = this.now()
          if (type !== 'pointermove') {
            this.lastCamera = this.last
          }
        },
        { capture: true, passive: true },
      )
    }
  }

  /* The last key, click, touch or wheel: a moving pointer is not an input to the camera. */
  get lastCameraAt(): number {
    return this.lastCamera
  }

  get lastSeconds(): number {
    return this.last / 1000
  }
}
