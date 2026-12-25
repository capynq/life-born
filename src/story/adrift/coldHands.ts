import type { Input } from '../flight/input'
import type { Hands } from '../flight/pilot'
import { KINDLE } from './adrift.constants'

/* Her engine is out: the keys turn her a little, and nothing else answers. */
export const coldHands = (input: Input): Hands => ({
  down: (first, second) => (first === 'KeyA' || first === 'KeyD' ? input.down(first, second) * KINDLE.turn : 0),
  click: () => false,
  held: false,
  mx: 0,
  my: 0,
})
