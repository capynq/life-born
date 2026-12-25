import { ERA } from '../../../systems/world/config'
import { CAP, cellAt, ROOF, stampPrism, stampRound, touches } from '../land/field'
import { unitOf } from '../land/noise'
import { M } from '../mats.constants'
import { FAMILY } from '../types'
import { OWNER, USED, WALLED_AT, type Site } from './stand'

const TAU = Math.PI * 2
/* Pieces of wall right round the town, and one tower to every so many. */
const PIECES = 132
const TOWER = 7

/* The town's wall, once the ground inside it is well filled: stone, clay or timber by the people, open where a way goes through between two towers. When towns outgrow it, a green ring road runs where it stood, and a gate or a length of it is kept here and there. */
export function paintWall(site: Site): void {
  const { f, land, plan, town } = site
  if (town.era < ERA.kingdoms || town.count < plan.walled * WALLED_AT || land.shelf) {
    return
  }
  const { wall } = plan.streets
  const kept = town.era <= ERA.earlyModern ? 1 : 0.08
  const mat = town.family === FAMILY.sandcourt ? M.adobeB : town.family === FAMILY.frostholm ? M.timberDark : M.stoneB
  const cap = town.family === FAMILY.sandcourt ? M.adobeA : town.family === FAMILY.frostholm ? M.shingle : M.stoneA
  for (let k = 0; k < PIECES; k++) {
    const [a, b] = [(k / PIECES) * TAU, ((k + 1) / PIECES) * TAU]
    const [ra, rb] = [wall.reach(a), wall.reach(b)]
    const [x0, y0] = [plan.centre.x + Math.cos(a) * ra, plan.centre.y + Math.sin(a) * ra]
    const [x1, y1] = [plan.centre.x + Math.cos(b) * rb, plan.centre.y + Math.sin(b) * rb]
    const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2]
    const c = cellAt(f, x, y)
    if (c < 0 || !touches(f, x, y, 8) || !land.dry(x, y) || land.river(x, y) < 2.4) {
      continue
    }
    const run = Math.hypot(x1 - x0, y1 - y0)
    const gate = f.owner[c] === 0 && site.used[c] === USED.way
    if (unitOf(plan.seed, 1200 + Math.floor(k / 6)) > kept) {
      continue
    }
    if (!gate) {
      stampPrism(f, { x, y, ux: (x1 - x0) / run, uy: (y1 - y0) / run, hw: run / 2 + 0.7, hd: 1.1, floor: f.ground[c], wall: 6, roof: ROOF.flat, rise: 0, matWall: mat, matTop: cap, owner: OWNER.wall })
    }
    if (k % TOWER === 0 && !gate) {
      stampRound(f, { x: x0, y: y0, r: 2.3, floor: f.ground[c], wall: 9, cap: town.family === FAMILY.sandcourt ? CAP.flat : CAP.cone, rise: 5, matWall: mat, matTop: town.family === FAMILY.sandcourt ? cap : town.family === FAMILY.frostholm ? M.shingle : M.slate, owner: OWNER.wall + 1 + k })
    }
  }
}
