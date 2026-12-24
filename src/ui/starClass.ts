import { STELLAR } from '../config'
import { BROWN_WORDS } from './rareWords.constants'
import { isBrownDwarf } from '../systems/rareStars'
import { starTempK } from '../systems/spin'

const RED_BELOW_K = 4000
const ORANGE_BELOW_K = 5200
const SUNLIKE_BELOW_K = 7000
const WHITE_BELOW_K = 9000

/* A main-sequence star's class, from the temperature its close-up and portrait draw (the same bands as the colour ramp: red, orange, yellow, white, blue); a hot star at the supernova threshold (35 game mass, which the label scale reads as 8 suns) or above is a blue giant. Under the mass that burns hydrogen it is no star at all. */
export function starClassOf(mass: number): string {
  if (isBrownDwarf(mass)) {
    return BROWN_WORDS.name
  }
  const tempK = starTempK(mass)
  if (tempK < RED_BELOW_K) {
    return 'Red dwarf'
  }
  if (tempK < ORANGE_BELOW_K) {
    return 'Orange dwarf'
  }
  if (tempK < SUNLIKE_BELOW_K) {
    return 'Sun-like star'
  }
  if (tempK < WHITE_BELOW_K) {
    return 'White star'
  }
  return mass >= STELLAR.wdMax ? 'Blue giant' : 'Blue-white star'
}
