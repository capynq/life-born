import { hash, mix } from '../../base/math'
import { WHEN } from './breach.constants'

/* On which second of this visit (counted from 1) a rock may come through the wall of that yard, or null: always the same for the same yard and visit. */
export function dueOn(civ: number, visit: number): number | null {
  const { yards, first, second, later } = WHEN
  if (visit < 1 || hash(civ, 911) >= yards) {
    return null
  }
  const { odds, least, most } = visit === 1 ? first : visit === 2 ? second : later
  return hash(civ * 13 + visit, 912) < odds ? mix(least, most, hash(civ * 13 + visit, 913)) : null
}
