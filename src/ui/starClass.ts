import { STELLAR } from '../config'
import { starTempK } from '../systems/spin'

const RED_BELOW_K = 4000
const ORANGE_BELOW_K = 5200
const SUNLIKE_BELOW_K = 7000
const WHITE_BELOW_K = 9000

/* A main-sequence star's class, from the temperature its close-up and portrait draw (the same bands as the colour ramp: red, orange, yellow, white, blue); a hot star at the supernova threshold (35 game mass, which the label scale reads as 8 suns) or above is a blue giant. */
export function starClassOf(mass: number): string {
  const tempK = starTempK(mass)
  if (tempK < RED_BELOW_K) {
    return 'RED DWARF'
  }
  if (tempK < ORANGE_BELOW_K) {
    return 'ORANGE DWARF'
  }
  if (tempK < SUNLIKE_BELOW_K) {
    return 'SUN-LIKE STAR'
  }
  if (tempK < WHITE_BELOW_K) {
    return 'WHITE STAR'
  }
  return mass >= STELLAR.wdMax ? 'BLUE GIANT' : 'BLUE-WHITE STAR'
}
