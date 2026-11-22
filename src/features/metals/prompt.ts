import type { Region } from '../../engine/region'
import { nearbyDust, nearestHalo, ventMetal, windShare } from './flows'
import { METALS, metalLedger } from './state'

/* Each birth stands for a population whose stars above 9 solar masses (absent from the game's IMF) explode within 3-35 Myr, about 1-13 game-s. Their metal is made at once: galaxy A's wind share leaves the box, and the rest lands on the nearest gas, or joins the nearest halo's hot gas when no gas is near. */
export function promptEnrich(region: Region, x: number, y: number, mass: number): void {
  const metal = METALS.prompt * mass
  if (!(metal > 0)) {
    return
  }
  const ledger = metalLedger(region)
  ledger.made.prompt += metal
  const blown = windShare(region) * metal
  ledger.escaped += blown
  const rest = metal - blown
  const near = nearbyDust(region, x, y, METALS.depositReach, METALS.depositCount)
  const { bodies } = region
  let total = 0
  for (const i of near) {
    total += bodies.mass[i]
  }
  if (!(total > 0)) {
    ventMetal(region, nearestHalo(region, x, y), rest, 1)
    return
  }
  for (const i of near) {
    bodies.metal[i] += (rest * bodies.mass[i]) / total
  }
}
