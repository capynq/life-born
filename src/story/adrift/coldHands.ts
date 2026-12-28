import type { Input } from '../flight/input'
import type { Hands } from '../flight/pilot'
import { KINDLE } from './adrift.constants'
import { KEYS } from '../flight/keys.constants'

/* Her engine is out: the keys turn her a little, and nothing else answers. */
export const coldHands = (input: Input): Hands => ({
  down: (first, second) => (first === KEYS.left[0] || first === KEYS.right[0] ? input.down(first, second) * KINDLE.turn : 0),
  cold: true,
  click: () => false,
  held: false,
  mx: 0,
  my: 0,
})
