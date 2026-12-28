import { STELLAR } from '../../config'
import { Kind } from '../../sim/bodies'
import { planetStateFor, type PlanetSpec, type PlanetState } from '../../systems'
import { ageHost, habitabilityLight, hostTimeOf, modeOfState } from '../../systems/habitability'
import { pairAt, turningMassOf } from '../../systems/pairDisplay'
import { lifetimeOfMass, YEARS_PER_GAME_SECOND } from '../../systems/star'
import type { FrameData } from '../../worker/protocol'
import { AHEAD, BURNT } from './turn.constants'

/* How many years from this frame the star still burns, of two the one that keeps the worlds; null for what is no star. */
export function yearsToEnd(frame: FrameData, seed: number, index: number): number | null {
  const { kind, ageSeconds } = hostTimeOf(frame, index)
  const span = lifetimeOfMass(turningMassOf(frame.mass[index], pairAt(seed, frame, index, frame.id[index])))
  return kind === Kind.Star ? Math.max(0, span - ageSeconds) * YEARS_PER_GAME_SECOND : null
}

/* What the star's own brightening makes of a world so many years from this frame. */
function aheadOf(frame: FrameData, seed: number, index: number, planet: PlanetSpec): (years: number) => PlanetState {
  const mass = frame.mass[index]
  const pair = pairAt(seed, frame, index, frame.id[index])
  const { kind, ageSeconds } = hostTimeOf(frame, index)
  const span = lifetimeOfMass(turningMassOf(mass, pair))
  return (years) => {
    const age = ageSeconds + years / YEARS_PER_GAME_SECOND
    const host = ageHost(mass, pair, { ageSeconds: age, kind, giant: kind !== Kind.WhiteDwarf && age >= STELLAR.giantFrom * span })
    return planetStateFor(planet, habitabilityLight(host.mass, host.pair))
  }
}

/* The star burns so many years longer, and that world still bears life on its ground then. */
export function lasts(frame: FrameData, seed: number, index: number, planet: PlanetSpec, years: number): boolean {
  return (yearsToEnd(frame, seed, index) ?? 0) > years && modeOfState(aheadOf(frame, seed, index, planet)(years)) === 1
}

/* How many years from this frame the star's own brightening leaves a living world as it is: 0 once it can carry no life, null if not within reach. A `bare` one has no life of its own, only people: it is lost when it is burnt, and null once it is. Read ahead from the star's light curve on the world's present path; the sim is not run. */
export function yearsToTurn(frame: FrameData, seed: number, index: number, planet: PlanetSpec, bare = false): number | null {
  const state = aheadOf(frame, seed, index, planet)
  const lost = (years: number): boolean => (bare ? BURNT.includes(state(years).cls) : modeOfState(state(years)) === 0)
  if (lost(0)) {
    return bare ? null : 0
  }
  let safe = 0
  let past: number = AHEAD.step
  while (!lost(past)) {
    if (past >= AHEAD.reach) {
      return null
    }
    safe = past
    past += AHEAD.step
  }
  while (past - safe > AHEAD.fine) {
    const half = (safe + past) / 2
    if (lost(half)) {
      past = half
    } else {
      safe = half
    }
  }
  return safe
}
