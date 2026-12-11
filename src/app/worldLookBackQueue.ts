/* The page's one sender of look-back asks (LB-132 slice B): the worker holds a single pending request and reads it once a frame, so two asks sent before a frame drop the first. This queue keeps one ask outstanding and sends the next when its answer arrives (the store's serial for that civ moves) or after TIMEOUT_MS, so a lost ask is sent again by its asker's next ask. An ask for a civ already waiting or in flight is not queued twice. */
const TIMEOUT_MS = 1500

export interface AnswerBook {
  serialOf(civ: number): number
}

export class LookBackQueue {
  private readonly waiting: number[] = []
  private flying: { civ: number; at: number; serial: number } | null = null

  constructor(
    private readonly book: AnswerBook,
    private readonly send: (civ: number) => void,
    private readonly now: () => number = () => performance.now(),
  ) {}

  ask(civ: number): void {
    if (this.flying?.civ !== civ && !this.waiting.includes(civ)) {
      this.waiting.push(civ)
    }
    this.pump()
  }

  /* Sends the next ask when none is in flight. Called with every ask and every read of an answer. */
  pump(): void {
    const flying = this.flying
    if (flying !== null && (this.book.serialOf(flying.civ) > flying.serial || this.now() - flying.at >= TIMEOUT_MS)) {
      this.flying = null
    }
    const civ = this.flying === null ? this.waiting.shift() : undefined
    if (civ !== undefined) {
      this.flying = { civ, at: this.now(), serial: this.book.serialOf(civ) }
      this.send(civ)
    }
  }

  get busy(): boolean {
    return this.flying !== null || this.waiting.length > 0
  }
}
