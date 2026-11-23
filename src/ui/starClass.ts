import { GAME_MASS_PER_SUN } from '../systems/star'
import { starTempK } from '../systems/spin'

const RED_BELOW_K = 4000
const ORANGE_BELOW_K = 5200
const SUNLIKE_BELOW_K = 7000
const WHITE_BELOW_K = 9000
const BLUE_GIANT_SUNS = 8

/* A main-sequence star's class, from the temperature its close-up and portrait draw (the same bands as the colour ramp: red, orange, yellow, white, blue); a hot star of 8 suns or more is a blue giant. */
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
  return mass / GAME_MASS_PER_SUN >= BLUE_GIANT_SUNS ? 'BLUE GIANT' : 'BLUE-WHITE STAR'
}
