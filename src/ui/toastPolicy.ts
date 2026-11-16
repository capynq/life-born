import type { SimEvent } from '../engine/events'
import { Kind } from '../sim/bodies'

export const TOAST_RATE_MS = 5000
const STAR_MILESTONES: readonly number[] = [10, 50, 100, 250, 500, 1000]

export class ToastPolicy {
  private stars = 0
  private readonly lastShown = new Map<string, number>()

  onEvent(e: SimEvent, now: number): string[] {
    switch (e.type) {
      case 'bang':
        return this.limited('bang', now, 'The Big Bang — matter rushes outward')
      case 'inflationEnd':
        return this.limited('inflationEnd', now, 'Inflation ends — gravity takes over')
      case 'starBorn':
        return this.starBorn()
      case 'starCollision': {
        const messages = this.limited('starCollision', now, 'Two stars collided — dust scattered')
        if (e.remnantKind === Kind.BlackHole) {
          messages.push(...this.limited('blackHole', now, 'A black hole is born'))
        }
        return messages
      }
      case 'capGrew':
        return this.limited('capGrew', now, `Dust cap grew to ${e.cap}`)
    }
    return []
  }

  private starBorn(): string[] {
    this.stars++
    if (this.stars === 1) {
      return ['First star ignited']
    }
    if (STAR_MILESTONES.includes(this.stars)) {
      return [`${this.stars} stars have been born`]
    }
    return []
  }

  private limited(key: string, now: number, message: string): string[] {
    const last = this.lastShown.get(key)
    if (last !== undefined && now - last < TOAST_RATE_MS) {
      return []
    }
    this.lastShown.set(key, now)
    return [message]
  }
}
