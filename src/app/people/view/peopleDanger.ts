import { CIV_FLAG } from '../../../features/civs/frame'
import type { CivInfo } from '../../civBook'
import { NEAR_YEARS, SIGHT_YEARS } from './peopleState.constants'

/* How close a people is to its end, and the state of the card and the rail that says so: `dusk`, a date is in sight, in amber; `near`, it is set and close, which turns the card red and slows the clock once. */
export type Danger = 'dusk' | 'near'

/* The one place for both rules, measured over 268 peoples and 132 ends (LB-147): `near` was never wrong and sees one end in three. Having come through a brink is no danger but a trait: it holds for a median 317 Myr, and a warning that is always there is not read. How poor or divided they are, a dark age or too many stars foretell nothing. */
export function dangerOf(info: Pick<CivInfo, 'flags' | 'endIn'>): Danger | null {
  if (info.endIn >= 0 && info.endIn < NEAR_YEARS) {
    return 'near'
  }
  return (info.flags & CIV_FLAG.twilight) !== 0 || (info.endIn >= 0 && info.endIn < SIGHT_YEARS) ? 'dusk' : null
}
