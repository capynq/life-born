import type { Need } from '../../flight/needs'
import { GIVES } from '../../hands/hands.constants'
import type { Load } from '../../hands/things/load'

/* What he has in his hands helps it. */
export const fills = (bears: Load | null, need: Need): boolean => (need === 'hull' ? bears === 'iron' : bears !== null && bears in GIVES && GIVES[bears as keyof typeof GIVES][need] > 0)
