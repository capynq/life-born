import { LIGHT_FLAG, STAGE, SWARM, TP } from './config'
import type { LightTable } from './lights'
import { PATTERN } from './patterns'
import type { Civ } from './types'

const MYR = 1e6
const TENTH = 0.1
const DECAY_PER_YEAR = TENTH / (SWARM.decayMyr * MYR)

/* A civ's swarms stand still while it is in one of these: a dark age; for a starfaring civ also a civil war, the pulling back after an overreach and a brink waiting for its answer; for an inward civ also an uprising (design 11.2). */
export function swarmPaused(civ: Civ): boolean {
  const p = civ.pattern
  if (civ.stage === STAGE.starfaring) {
    if (p >= 0 && (p === PATTERN.darkAge || p === PATTERN.civilWar || (p === PATTERN.overreach && civ.phase === 1))) {
      return true
    }
    const brink = civ.tpState[TP.brink]
    return brink === 1 || brink === 2
  }
  return civ.stage !== STAGE.inward || p === PATTERN.darkAge || p === PATTERN.inwardUprising
}

const HOME_RATE = TENTH / (SWARM.homeTenthMyr * MYR)
const INWARD_RATE = TENTH / (SWARM.inwardTenthMyr * MYR)

/* The swarm a civ's own light gains per year: a tenth per tenthMyr / P at the home star (inward civs faster), lightRate times that and times the light's richness anywhere else. */
export function ratePerYear(civ: Civ, light: number, rich: number): number {
  const base = civ.P * (civ.stage === STAGE.inward ? INWARD_RATE : HOME_RATE)
  return light === civ.home ? base : base * SWARM.lightRate * rich
}

function homeSwarm(civ: Civ, t: LightTable): number {
  return t.owner[civ.home] === civ.id ? t.swarm[civ.home] : 0
}

/* The start gates (design 11.2): the home star of a starfaring civ 200 Myr after the leap at P 0.5 and K 0.4; of an inward civ 100 Myr after it stayed home at P 0.4; any other light held 300 Myr, at share 0.6, once the civ's home swarm is at 0.5. */
function mayStart(civ: Civ, t: LightTable, s: number, light: number, year: number): boolean {
  if (light === civ.home) {
    if (civ.stage === STAGE.inward) {
      return year - civ.stageYear >= SWARM.inwardStartMyr * MYR && civ.P >= SWARM.inwardP
    }
    return year - civ.stageYear >= SWARM.homeStartMyr * MYR && civ.P >= SWARM.homeP && civ.K >= SWARM.homeK
  }
  return year - t.since[s] >= SWARM.lightHeldMyr * MYR && t.share[s] >= SWARM.lightShare && homeSwarm(civ, t) >= SWARM.lightHomeSwarm
}

/* One visit of the light tier to settled light `light` (slot s) at `year`: starts the swarm when its gates open, otherwise brings it up to `year` at the civ's rate unless paused (a settled light also by its own shortage). Returns the swarm now, which the caller's production reads. swarmAt below 0 marks a swarm not begun. */
export function visitSwarm(civ: Civ, t: LightTable, s: number, light: number, year: number): number {
  const at = t.swarmAt[light]
  if (at < 0) {
    if (mayStart(civ, t, s, light, year) && !swarmPaused(civ)) {
      t.swarmAt[light] = year
    }
    return 0
  }
  t.swarmAt[light] = year
  const v = t.swarm[light]
  if (year <= at || v >= 1 || swarmPaused(civ) || (light !== civ.home && (t.flags[s] & LIGHT_FLAG.short) !== 0)) {
    return v
  }
  const next = v + ratePerYear(civ, light, t.rich[s]) * (year - at)
  t.swarm[light] = next > 1 ? 1 : next
  return t.swarm[light]
}

/* Whether `visitSwarm` would let the swarm of settled light `light` (table slot s) grow now: begun, not full, its owner not paused and, away from the home star, not short. Read-only; the same test as the growth line of `visitSwarm`. */
export function swarmBuilding(civ: Civ, t: LightTable, s: number, light: number): boolean {
  return t.swarmAt[light] >= 0 && t.swarm[light] < 1 && !swarmPaused(civ) && (light === civ.home || (t.flags[s] & LIGHT_FLAG.short) === 0)
}

/* The swarm on a light at `year`, evaluated and never written: a held light keeps the value of its last visit, a derelict one loses a tenth per decayMyr from the year it was left. */
export function swarmNow(t: LightTable, light: number, year: number): number {
  const v = t.swarm[light]
  if (t.owner[light] >= 0 || t.swarmAt[light] < 0 || v <= 0) {
    return v
  }
  const left = v - DECAY_PER_YEAR * Math.max(0, year - t.swarmAt[light])
  return left > 0 ? left : 0
}

/* A settler takes the light: it inherits what is left of a derelict swarm (salvage), written back at the settle's own year. A swarm that has fully decayed starts over. */
export function inheritSwarm(t: LightTable, light: number, year: number): void {
  if (t.swarmAt[light] < 0) {
    return
  }
  const left = swarmNow(t, light, year)
  t.swarm[light] = left
  t.swarmAt[light] = left > 0 ? year : -1
}

/* The light is let go (abandoned, or its owner ended and nobody took it): its swarm becomes a derelict from this year. */
export function abandonSwarm(t: LightTable, light: number, year: number): void {
  if (t.swarmAt[light] < 0) {
    return
  }
  t.swarmAt[light] = t.swarm[light] > 0 ? year : -1
}

/* A star that became a neutron star or a black hole, or left: nothing to capture. */
export function clearSwarm(t: LightTable, light: number): void {
  t.swarm[light] = 0
  t.swarmAt[light] = -1
}
