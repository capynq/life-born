import { STAGE } from '../systems/civ/config'

/* What the dock's hold words say the clock slows for. */
export const AGE_WORDS: Readonly<Record<number, string>> = { [STAGE.rising]: 'rise to farms', [STAGE.settled]: 'farming age', [STAGE.worldwide]: 'city age', [STAGE.spacefaring]: 'space age' }
export const UNKNOWN_AGE_WORDS = 'age'
export const WAR_WORDS = 'war'
