import { Kind } from '../sim/bodies'
import { BOW, HYDROGEN_LIMIT, IMPACT_DUST, SOOT, SPIN_DISC } from './rareStars.constants'
import { breakupOmega } from './spin'
import { GAME_MASS_PER_SUN } from './star'

/* The rare stars (LB-144): what makes one, from the sim's own numbers. Each rule but the first gives how strongly it shows, 0 for a star that is none. */

const share = (v: number, from: number, to: number): number => Math.min(1, Math.max(0, (v - from) / (to - from)))

/* Too light to burn hydrogen: a brown dwarf, whatever the sim calls it. */
export function isBrownDwarf(mass: number): boolean {
  return mass > 0 && mass < HYDROGEN_LIMIT
}

/* How much wider than tall its spin makes a star, by the share of the spin that would break it up. */
export function oblateAt(share: number): number {
  return 0.5 * share * share
}

export function breakupShare(mass: number, omega: number): number {
  return Math.min(1, Math.abs(omega) / breakupOmega(Kind.Star, mass))
}

/* The disc of a star flattened by its spin. */
export function spinDiscOf(mass: number, omega: number, giant: boolean): number {
  return giant || mass < SPIN_DISC.least ? 0 : share(breakupShare(mass, omega), SPIN_DISC.from, SPIN_DISC.full)
}

/* The soot of a carbon giant; `fuel` is the share it has used, `metals` its metals against the Sun's. */
export function sootOf(mass: number, giant: boolean, fuel: number, metals: number): number {
  const suns = mass / GAME_MASS_PER_SUN
  const least = Math.min(SOOT.heaviest, Math.max(SOOT.lightest, SOOT.least + SOOT.perMetal * Math.log10(Math.max(SOOT.leastMetals, metals))))
  return !giant || suns < least || suns > SOOT.most ? 0 : share(fuel, SOOT.from, SOOT.full)
}

/* The dust of the last world of a star that something huge struck; `hit` is the frame's sysHit. */
export function impactDustOf(hit: number, time: number): number {
  if ((hit & IMPACT_DUST.killBit) === 0) {
    return 0
  }
  const since = time - (Math.floor(hit / IMPACT_DUST.perBin) - 1)
  return since < 0 ? 0 : 1 - share(since, IMPACT_DUST.thinsFrom, IMPACT_DUST.lasts)
}

/* The bow of a star flung out by its partner's death: `rank` is the share of its galaxy's stars that go slower through their gas than it does, `had` whether it wears one already. Stars go fast through gas as a rule, so only one that stands out counts, and it is let go later than it is taken. */
export function bowOf(speed: number, rank: number, had: boolean): number {
  return rank < (had ? BOW.off : BOW.on) ? 0 : Math.min(share(rank, BOW.off, BOW.full), share(speed, BOW.from, BOW.fast))
}

/* The share of sorted speeds that are below one. */
export function rankIn(sorted: ArrayLike<number>, speed: number): number {
  let [low, high] = [0, sorted.length]
  while (low < high) {
    const mid = (low + high) >> 1
    if (sorted[mid] < speed) {
      low = mid + 1
    } else {
      high = mid
    }
  }
  return sorted.length === 0 ? 0 : low / sorted.length
}
