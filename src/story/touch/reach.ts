import type { Flight } from '../flight/flight'
import type { Lore } from '../lore/lore'
import { rigPrepsOf } from '../globes/rigPreps'
import { canLand } from '../land/ground/groundWorld'
import type { StorySystem, World } from '../system/storySystem'
import { REACH } from './touch.constants'

type Knows = Pick<Lore, 'times'>

/* He has not stood on a ground yet: his own press brings her down from farther off, and nothing else does. */
export const reachOf = (lore: Knows): number => (lore.times('land') === 0 ? REACH.first : REACH.ship)

/* The world she could be brought down on from here: the one that is ringed for him, else the one she is beside. */
export function reached({ ship, whole }: Pick<Flight, 'ship' | 'whole'>, lore: Knows, ringed: World | null): World | null {
  if (whole.open) {
    return null
  }
  const reach = reachOf(lore)
  return [ringed, ship.field.world].find((w) => w !== null && Math.hypot(ship.x - w.x, ship.y - w.y) <= w.r * reach) ?? null
}

/* There is a ground to come down on. */
export const isGround = (system: StorySystem, w: World): boolean => canLand(rigPrepsOf(system)[w.id].prep)
