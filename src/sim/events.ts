export type SimEvent =
  | { type: 'bang'; time: number; count: number }
  | { type: 'inflationEnd'; time: number }

export class EventQueue {
  private pending: SimEvent[] = []

  push(event: SimEvent): void {
    this.pending.push(event)
  }

  drain(): SimEvent[] {
    const events = this.pending
    this.pending = []
    return events
  }

  get size(): number {
    return this.pending.length
  }
}
