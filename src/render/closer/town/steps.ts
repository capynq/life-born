import { hash32 } from '../../../sim/rng'
import { ERA } from '../../../systems/world/config'
import { raiseGreat } from '../build/great/great'
import { raiseLandmark } from '../build/great/landmark'
import { cellAt, FORE } from '../land/field'
import { paintFields } from './paintFields'
import { paintHarbour } from './paintHarbour'
import { paintHouses, paintYards } from './paintLots'
import { paintTrees } from './paintTrees'
import { paintWall } from './paintWall'
import { decay, isDead } from '../ruin/decay'
import { fillMarket, paintWays } from '../ways/paintWays'
import { OWNER, type Site } from './stand'

/* Sets a town on its bare land, from the ground up, in the part of the field its clip leaves open. */
export function setTown(site: Site): void {
  site.air.clear()
  paintWays(site)
  paintYards(site)
  paintFields(site)
  paintHouses(site)
  landmark(site)
  great(site)
  paintWall(site)
  paintHarbour(site)
  if (!isDead(site.town)) {
    fillMarket(site)
  }
  decay(site)
  paintTrees(site)
}

function landmark(site: Site): void {
  const { f, plan, town } = site
  const c = cellAt(f, plan.shrine.x, plan.shrine.y)
  if (c >= 0 && town.count > 2) {
    raiseLandmark(f, town.family, { x: plan.shrine.x, y: plan.shrine.y, floor: f.ground[c], era: town.era, owner: OWNER.landmark, form: hash32(plan.seed, 77) & 1 })
  }
}

/* The new town's place is built on once the town has grown out to it. */
function great(site: Site): void {
  const { f, plan, town } = site
  const { crown } = plan
  const c = cellAt(f, crown.x, crown.y)
  if (c >= 0 && town.was >= ERA.industrial && town.count > crown.walk) {
    raiseGreat(f, town.family, { x: crown.x, y: crown.y, r: crown.r, floor: f.ground[c], era: town.was, seed: hash32(plan.seed, 78), owner: OWNER.great, tall: Math.round(crown.y * FORE) - 6 })
  }
}
