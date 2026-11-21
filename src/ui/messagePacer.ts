import { MESSAGE_GAP_MS } from '../app/finaleTiming'
import type { Message } from './messages'

export type Cancel = () => void

export class MessagePacer {
  private readonly queue: Message[] = []
  private nextAt = Number.NEGATIVE_INFINITY
  private cancelTimer: Cancel | null = null

  constructor(
    private readonly emit: (messages: readonly Message[]) => void,
    private readonly clock: () => number = () => performance.now(),
    private readonly later: (run: () => void, ms: number) => Cancel = (run, ms) => {
      const id = setTimeout(run, ms)
      return () => {
        clearTimeout(id)
      }
    },
    private readonly gapMs: number = MESSAGE_GAP_MS,
  ) {}

  push(messages: readonly Message[]): void {
    this.queue.push(...messages)
    this.drain()
  }

  cancel(): Message[] {
    this.cancelTimer?.()
    this.cancelTimer = null
    return this.queue.splice(0)
  }

  private drain(): void {
    while (this.queue.length > 0 && this.cancelTimer === null) {
      const now = this.clock()
      if (this.nextAt <= now) {
        const next = this.queue.shift()
        this.nextAt = now + this.gapMs
        if (next !== undefined) {
          this.emit([next])
        }
      } else {
        this.cancelTimer = this.later(() => {
          this.cancelTimer = null
          this.drain()
        }, this.nextAt - now)
      }
    }
  }
}
