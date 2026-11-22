const LOW_MASS = 1
const DECADES = 4
const BINS_PER_DECADE = 32
const BIN_COUNT = DECADES * BINS_PER_DECADE

/* The masses of the stars born so far, as counts over fixed log-spaced bins from 1 to 10,000 game mass (7.5% wide) plus the largest, so the ledger holds the same few hundred numbers however long the universe runs. */
export interface BirthMassHist {
  n: number
  max: number
  bins: number[]
}

export function emptyBirthMassHist(): BirthMassHist {
  return { n: 0, max: 0, bins: new Array<number>(BIN_COUNT).fill(0) }
}

function binOf(mass: number): number {
  const bin = Math.floor(Math.log10(Math.max(mass, LOW_MASS) / LOW_MASS) * BINS_PER_DECADE)
  return Math.min(BIN_COUNT - 1, bin)
}

export function addBirthMass(hist: BirthMassHist, mass: number): void {
  hist.n++
  hist.bins[binOf(mass)]++
  hist.max = Math.max(hist.max, mass)
}

/* The mass at quantile q: the middle of the bin that holds it, never above the largest birth. */
export function birthMassQuantile(hist: BirthMassHist, q: number): number {
  if (hist.n === 0) {
    return Number.NaN
  }
  const target = q * (hist.n - 1)
  let seen = 0
  for (let k = 0; k < BIN_COUNT; k++) {
    seen += hist.bins[k]
    if (seen > target) {
      return Math.min(hist.max, LOW_MASS * Math.pow(10, (k + 0.5) / BINS_PER_DECADE))
    }
  }
  return hist.max
}
