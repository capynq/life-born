import type { Input } from '../../flight/input'
import { MOVES } from '../../flight/keys.constants'
import { ANSWER } from './answer.constants'

/* A card under a pointer that rests goes by itself: as he flies on, by the way back, or once it was there to be read. It stays away until the pointer has left what it tells of. */
export class Shut {
  private at: string | null = null
  private s = 0
  private shut = false
  private moves = false

  /* It is over now. */
  now(): void {
    this.shut = this.at !== null
  }

  /* The moment he sets off; `led`: she is brought somewhere. */
  sets(input: Pick<Input, 'down'>, led = false): boolean {
    const was = this.moves
    this.moves = led || MOVES.some((k) => input.down(k) > 0)
    return this.moves && !was
  }

  /* He asks for it anew. */
  anew(): void {
    this.s = 0
    this.shut = false
  }

  /* Whether what the pointer is `on` still tells of itself. */
  tells(dt: number, on: string | null): boolean {
    if (on !== this.at) {
      this.at = on
      this.anew()
    }
    this.s += dt
    this.shut ||= this.s > ANSWER.rests
    return on !== null && !this.shut
  }
}
