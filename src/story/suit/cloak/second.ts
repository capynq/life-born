import type { Pilot } from '../../land/pilot/pilot'
import type { Will } from '../../land/will'
import { CHAIN, LEAP } from '../../leap/leap.constants'
import { canSail } from './sail'

/* So near the ground a press is for the leap after this one. */
export const lands = ({ climb, lift }: Pilot): boolean => lift < 0 && climb < -lift * LEAP.rise * CHAIN.early

/* The second press in the air, held: it opens the cloak, and let go the cloak closes. The first one, however long it is held, only leaps. */
export class Second {
  /* What holds it open now. */
  by: 'key' | 'mouse' | null = null

  clear(): void {
    this.by = null
  }

  /* `button`: the one that leads his leaps is down. True while he holds it open. */
  step({ act, rest, click }: Pick<Will, 'act' | 'rest' | 'click'>, button: boolean, pilot: Pilot): boolean {
    if (!canSail(pilot)) {
      this.by = null
      return false
    }
    if (this.by === null && !lands(pilot)) {
      this.by = act ? 'key' : click !== null && button ? 'mouse' : null
    }
    if (this.by === 'key' ? !rest : !button) {
      this.by = null
    }
    return this.by !== null
  }
}
