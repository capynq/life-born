import { inHollow } from '../plans/plan'
import { HOLLOWS, INNER, WAYS, WELL } from '../plans/yardRooms.constants'

const ROOMS = { rooms: HOLLOWS, doors: WAYS }
const BARRED = { rooms: HOLLOWS, doors: WAYS.slice(1) }
const DIAGONAL = Math.SQRT1_2

/* A round of that size is wholly in the rooms there, and not in the lock. `barred`: the door to the well is shut. */
export function fits(x: number, y: number, r: number, barred: boolean): boolean {
  const plan = barred ? BARRED : ROOMS
  if (x - r <= INNER.x1) {
    return false
  }
  for (let k = 0; k < 8; k++) {
    const [c, s] = [ROUND[k * 2] * r, ROUND[k * 2 + 1] * r]
    if (!inHollow(plan, Math.floor(x + c), Math.floor(y + s))) {
      return false
    }
  }
  return true
}

const ROUND = [1, 0, DIAGONAL, DIAGONAL, 0, 1, -DIAGONAL, DIAGONAL, -1, 0, -DIAGONAL, -DIAGONAL, 0, -1, DIAGONAL, -DIAGONAL]

/* Where nothing weighs anything. */
export const floats = (x: number): boolean => x > WELL.x0 && x < WELL.x1
