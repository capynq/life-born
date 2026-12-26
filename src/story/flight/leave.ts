import type { Input } from './input'
import { KEYS, LEAVE_S, PULSE_S, STEERING } from './keys.constants'

/* Leaving is a held Shift, begun by a fresh press: a ring fills, and when it is full he leaves. */
export class Leave {
  share = 0
  /* It lights the ring of one who tries to fly off where he is held. */
  pulse = 0
  private armed = false

  refuse(dt: number, input: Pick<Input, 'took'>): void {
    this.pulse = STEERING.map((k) => input.took(k)).includes(true) ? 1 : Math.max(0, this.pulse - dt / PULSE_S)
  }

  /* Nobody leaves from here now, or he is elsewhere: no key is read for it. */
  away(): void {
    this.rest()
    this.pulse = 0
  }

  private rest(): void {
    this.armed = false
    this.share = 0
  }

  step(dt: number, input: Pick<Input, 'took' | 'down'>): boolean {
    this.armed = KEYS.shift.map((k) => input.took(k)).includes(true) || this.armed
    if (!this.armed || input.down(...KEYS.shift) === 0) {
      this.rest()
      return false
    }
    this.share = Math.min(1, this.share + dt / LEAVE_S)
    if (this.share < 1) {
      return false
    }
    this.rest()
    return true
  }
}
