import { hash32 } from '../../../sim/rng'
import { ERA } from '../../../systems/world/config'
import { cellAt, FORE, ROOF, stampPrism } from '../land/field'
import { SHORE } from '../land/landform.constants'
import { smoothstep } from '../land/noise'
import { N_UP } from '../light/normals'
import { M } from '../mats.constants'
import { CROPS, DITCH, FARM, FARM_REACH, FARM_SHARE, STRIP, STRIP_LONG } from './fields.constants'
import { isDead } from '../ruin/decay'
import { OWNER, USED, type Site } from './stand'
import { fashionOf, pick } from '../build/style'

/* The farm a spot belongs to: the nearest of a jittered net of farmyards, and how much farther the next one lies. */
const farm = { id: 0, x: 0, y: 0, edge: 0 }

function farmAt(seed: number, x: number, y: number): void {
  const [ci, cj] = [Math.floor(x / FARM), Math.floor(y / FARM)]
  let [near, next] = [Infinity, Infinity]
  for (let j = cj - 1; j <= cj + 1; j++) {
    for (let i = ci - 1; i <= ci + 1; i++) {
      const h = hash32(seed, i * 7919 + j * 104729)
      const fx = (i + 0.2 + ((h & 255) / 255) * 0.6) * FARM
      const fy = (j + 0.2 + (((h >>> 8) & 255) / 255) * 0.6) * FARM
      const d = Math.hypot(x - fx, y - fy)
      if (d < near) {
        next = near
        near = d
        farm.id = h
        farm.x = fx
        farm.y = fy
      } else if (d < next) {
        next = d
      }
    }
  }
  farm.edge = next - near
}

const farmed = (site: Site): boolean => {
  const { plan, town } = site
  const off = Math.hypot(farm.x - plan.centre.x, farm.y - plan.centre.y) - town.reach
  return ((farm.id >>> 16) & 255) / 255 < FARM_SHARE[town.era] * (1 - smoothstep(FARM_REACH[town.era] * 0.55, FARM_REACH[town.era] * 1.25, off))
}

/* What a field shows at a spot: its crop in rows, or the hedge and the balk between two strips. */
function cropAt(x: number, y: number, era: number): number {
  if (farm.edge < 1.6) {
    return M.path
  }
  const turn = ((farm.id >>> 4) & 1023) / 1023 * Math.PI
  const [c, s] = [Math.cos(turn), Math.sin(turn)]
  const u = (x - farm.x) * c + (y - farm.y) * s
  const v = (y - farm.y) * c - (x - farm.x) * s
  const wide = STRIP * (era >= ERA.industrial ? 1.9 : 1) * (0.8 + ((farm.id >>> 24) & 15) / 24)
  const [su, sv] = [Math.floor(u / STRIP_LONG + 0.5), Math.floor(v / wide)]
  const h = hash32(farm.id, su * 31 + sv * 1009)
  const [du, dv] = [u - (su - 0.5) * STRIP_LONG, v - sv * wide]
  if (dv < 0.9 || du < 0.9) {
    return (h & 7) < 3 ? M.hedge : M.meadow
  }
  const crop = pick(CROPS, h >>> 5)
  return crop !== M.meadow && Math.floor(dv / 1.5) % 2 === 1 && (h & 96) !== 0 ? (crop === M.cropA ? M.cropC : crop === M.furrow ? M.mud : M.cropB) : crop
}

export function paintFields(site: Site): void {
  const { f, land, plan, town, used } = site
  const { ox, oy } = f.frame
  if (FARM_REACH[town.era] === 0 || land.shelf) {
    return
  }
  const yards = new Map<number, { x: number; y: number; id: number }>()
  const { i0, i1, j0, j1 } = f.clip
  for (let j = j0; j < j1; j++) {
    const y = (j - oy) / FORE
    for (let i = i0, c = j * f.w + i0; i < i1; i++, c++) {
      const x = i - ox
      if (used[c] !== USED.free || land.water(x, y) > SHORE - 0.03 || Math.hypot(x - plan.centre.x, y - plan.centre.y) < town.reach * 0.5) {
        continue
      }
      const stream = land.river(x, y)
      if (stream < 2 || land.steep(x, y) > 0.34 || land.cold(x, y) > 0.5 || (land.sandy(x, y) > 0.6 && stream > DITCH)) {
        continue
      }
      farmAt(plan.seed, x, y)
      if (farmed(site)) {
        const crop = cropAt(x, y, town.era)
        f.matTop[c] = isDead(town) && crop !== M.hedge ? ((farm.id >>> 7) & 1) === 0 ? M.meadow : M.dry : crop
        f.facing[c] = N_UP
        used[c] = USED.field
        yards.set(farm.id, { x: farm.x, y: farm.y, id: farm.id })
      }
    }
  }
  yards.forEach((yard) => farmyard(site, yard.x, yard.y, yard.id))
}

/* A farmhouse and its barn in the middle of their land. */
function farmyard(site: Site, x: number, y: number, id: number): void {
  const { f, town, used } = site
  const c = cellAt(f, x, y)
  if (c < 0 || used[c] !== USED.field) {
    return
  }
  const style = fashionOf(town.family, Math.min(town.era, ERA.industrial))
  const turn = ((id >>> 4) & 1023) / 1023 * Math.PI
  const [ux, uy] = [Math.cos(turn), Math.sin(turn)]
  const floor = f.ground[c]
  const mat = pick(style.walls, id >>> 3)
  const flat = town.family === 1
  const part = (dx: number, dy: number, hw: number, hd: number, wall: number, roof: number, k: number): void => {
    stampPrism(f, { x: x + dx * ux - dy * uy, y: y + dx * uy + dy * ux, ux, uy, hw, hd, floor, wall, roof: flat ? ROOF.flat : ROOF.gable, rise: 3, matWall: mat, matTop: roof, matGable: mat, pattern: 1, owner: OWNER.farm + (id & 1023) * 2 + k })
  }
  part(0, 0, 3, 2, 3, pick(style.roofs, id >>> 6), 0)
  part(6, 3, 4.2, 2.3, 3, pick(style.roofs, id >>> 9), 1)
}
