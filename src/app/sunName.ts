import type { SunIndex } from '../systems/pairStars'
import { SUN_LETTERS } from './pairStarCard.constants'

export function sunName(name: string, sun: SunIndex): string {
  return `${name} ${SUN_LETTERS[sun]}`
}
