import type { Herd } from '../../beasts/herd/herd'
import type { Land } from '../../beasts/herd/footing'
import type { Cell } from '../../land/here'
import type { Pilot } from '../../land/pilot/pilot'
import type { Hamlet } from '../../village/village'
import type { Pack } from './pack'

/* A round they do not go into. */
export interface Bar {
  readonly at: Cell
  readonly r: number
}

/* He, as they see him: how fast he goes, whether he bears fire, sits on a beast or has one of his by him, and for how many seconds he has been out of her. */
export interface Him {
  readonly at: Pilot
  readonly speed: number
  readonly torch: boolean
  readonly rides: boolean
  readonly friend: boolean
  readonly out: number
}

/* All that is about them. `calm`: nothing worse goes on. */
export interface Field {
  readonly land: Land
  readonly him: Him | null
  readonly bars: readonly Bar[]
  readonly herds: readonly Herd[]
  readonly homes: readonly Hamlet[]
  readonly calm: boolean
}

/* What they go after. False once that is over. */
export interface Hunt {
  readonly of: 'him' | 'herd' | 'village'
  step(dt: number, field: Field, pack: Pack): boolean
  /* One that may not be called away to anything else now. */
  busy(who: unknown): boolean
}
