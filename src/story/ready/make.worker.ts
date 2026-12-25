import { brewing } from './brew'
import { putMade } from './madeStore'
import { packMade, type Made } from './pack'
import { BREW } from './ready.constants'

export type ToMaker = { kind: 'make'; seed: number } | { kind: 'hold'; on: boolean }

/* One universe is made at a time, a short slice and then a longer rest. A seed with no star is given up for the next. */
class Batch {
  private brew: ReturnType<typeof brewing> | null = null
  private seed = 0
  private held = false
  private due: ReturnType<typeof setTimeout> | undefined

  take(message: ToMaker): void {
    if (message.kind === 'make') {
      this.seed = message.seed
      this.brew = brewing(this.seed)
    } else {
      this.held = message.on
    }
    this.next(0)
  }

  private next(ms: number): void {
    clearTimeout(this.due)
    this.due = setTimeout(() => this.slice(), ms)
  }

  private slice(): void {
    if (this.held || this.brew === null) {
      return
    }
    const from = performance.now()
    let step: IteratorResult<undefined, Made | null>
    try {
      step = this.brew.next()
    } catch (error) {
      this.over()
      throw error
    }
    const { done, value } = step
    if (!done) {
      this.next((performance.now() - from) * BREW.rests)
    } else if (value === null) {
      this.seed = (this.seed + 1) >>> 0
      this.brew = brewing(this.seed)
      this.next(0)
    } else {
      this.brew = null
      /* One that could not be kept ends it too. */
      void packMade(value).then(putMade).then(() => this.over(), () => this.over())
    }
  }

  private over(): void {
    this.brew = null
    postMessage('over')
  }
}

const batch = new Batch()
addEventListener('message', ({ data }: MessageEvent<ToMaker>) => batch.take(data))
