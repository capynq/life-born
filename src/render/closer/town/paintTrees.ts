import { hash32 } from '../../../sim/rng'
import { BIOME } from '../../../surface/biomes'
import { biomeOf } from '../light/albedo'
import { cellAt, FORE, stampCrown } from '../land/field'
import { SHORE } from '../land/landform.constants'
import { mix, smoothstep } from '../land/noise'
import { M } from '../mats.constants'
import { isDead } from '../ruin/decay'
import { plantBroad } from '../ways/paintBroad'
import { OWNER, USED, type Site } from './stand'

const NET = 4.2
/* The widest a crown reaches from its foot. */
const CROWN = 4

const roomFor = (site: Site, x: number, y: number): boolean => {
  const { f, used } = site
  for (const [dx, dy] of [[0, 0], [2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]] as const) {
    const c = cellAt(f, x + dx, y + dy)
    if (c < 0 || used[c] !== USED.free) {
      return false
    }
  }
  return true
}

function kindAt(site: Site, x: number, y: number, h: number, home: number): number {
  if (site.land.deep) {
    return [M.kelp, M.kelp, M.leafC, M.coralA, M.kelp, M.leafB, M.coralB, M.kelp][(h >>> 9) & 7]
  }
  if (home === BIOME.hotDesert || home === BIOME.beach) {
    return site.land.river(x, y) < 20 || home === BIOME.beach ? M.palm : (h & 3) === 0 ? M.hedge : M.reed
  }
  const cold = site.land.cold(x, y) + site.land.height(x, y) * 0.014 + (home === BIOME.taiga ? 0.75 : 0.1)
  if (cold > 0.42 + ((h & 255) / 255) * 0.4) {
    return (h & 256) !== 0 ? M.conifer : M.coniferDark
  }
  return [M.leafA, M.leafB, M.leafB, M.leafC][(h >>> 9) & 3]
}

/* The woods, thick and thin as the land bears them, drawn back from the town and its fields as far as people have cut them. */
export function paintTrees(site: Site): void {
  plantBroad(site)
  const { f, land, plan, town } = site
  const { ox, oy } = f.frame
  const home = biomeOf(land.site)
  const { clip } = f
  const [i1, j1] = [Math.ceil((clip.i1 - ox + CROWN) / NET), Math.ceil(((clip.j1 - oy) / FORE + CROWN) / NET)]
  for (let j = Math.floor(((clip.j0 - oy) / FORE - CROWN) / NET) - 1; j <= j1; j++) {
    for (let i = Math.floor((clip.i0 - ox - CROWN) / NET) - 1; i <= i1; i++) {
      const h = hash32(land.seed, (i + 512) * 4099 + j)
      const x = (i + ((h & 255) / 255)) * NET
      const y = (j + (((h >>> 8) & 255) / 255)) * NET
      const off = Math.hypot(x - plan.centre.x, y - plan.centre.y)
      const wild = isDead(town) ? town.green : 0
      const cut = town.count === 0 ? 1 : mix(0.12 + 0.88 * smoothstep(town.reach * 0.8, town.reach * 1.5 + 22, off), 1, wild)
      /* Woods stand in masses with glades between: how far inside one a spot lies. */
      const bears = land.wood(x, y)
      const inside = land.noise.fbm(x / 36 + 31, y / 36) - (0.68 - 0.3 * bears)
      const by = land.river(x, y) < 14 ? 0.18 : 0
      const wood = (bears * 0.07 + 0.95 * smoothstep(-0.03, 0.05, inside) * Math.min(1, bears * 3) + by) * cut
      if (((h >>> 16) & 1023) / 1023 > wood || land.water(x, y) > SHORE - 0.035 || land.river(x, y) < 1.5 || land.steep(x, y) > 0.95 || !roomFor(site, x, y)) {
        continue
      }
      const kind = kindAt(site, x, y, h >>> 3, home)
      const weed = land.deep && kind !== M.coralA && kind !== M.coralB
      const pointed = kind === M.conifer || kind === M.coniferDark || weed
      const bush = kind === M.reed || kind === M.hedge || (land.deep && !weed)
      const grow = (0.72 + ((h >>> 21) & 255) / 510) * (0.82 + 0.34 * smoothstep(0, 0.14, inside))
      stampCrown(f, { x, y }, (weed ? 1.3 : pointed ? 1.9 : bush ? 1.3 : 2.4) * grow, (pointed ? 8.5 : bush ? 2.2 : 6.2) * grow, kind, OWNER.tree + ((h >>> 4) & 0x7fff), pointed)
    }
  }
}
