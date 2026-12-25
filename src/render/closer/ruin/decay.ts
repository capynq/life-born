import { hash32 } from '../../../sim/rng'
import { N_UP } from '../light/normals'
import { STATUS } from '../layers'
import { FORE } from '../land/field'
import { clamp, smoothstep } from '../land/noise'
import { CAUSE } from '../types'
import { OWNER, USED, type Site, type Stand } from '../town/stand'
import { BARREN, ENDS, GREENS, GREEN_LEAST, GREEN_STEPS, HIGH, IVY, PLAIN_END, RUIN_LIFE, WORN, type End } from './decay.constants'

/* How far the green has taken a dead town back, 0 to 1 in steps: fast at first, then as slowly as its walls wear. */
export function greenOf(ruinAge: number, era: number): number {
  const t = Math.sqrt(Math.max(0, ruinAge) / RUIN_LIFE[clamp(era, 0, RUIN_LIFE.length - 1)])
  return Math.round(clamp(GREEN_LEAST + t, 0, 1) * GREEN_STEPS) / GREEN_STEPS
}

export const isDead = (town: Stand): boolean => town.cause !== CAUSE.none

const unit = (seed: number, k: number): number => (hash32(seed, k) >>> 8) / 16777216

/* Whether a Fall threw the town back: what its great days built stands dark and broken over the new village. */
export const outlived = (town: Stand): boolean => town.was > town.era
export const isGreat = (owner: number): boolean => owner >= OWNER.great && owner < OWNER.farm

/* Whether what a cell belongs to has fallen: a ruined lot, or in a dead town all but the woods. */
function fallen(town: Stand, owner: number, lots: number): boolean {
  if (owner === 0 || owner >= OWNER.tree) {
    return false
  }
  if (owner <= lots) {
    return owner <= town.count && town.status[owner - 1] === STATUS.ruin
  }
  return isDead(town) || (outlived(town) && isGreat(owner))
}

/* Breaks down what an end has left without people: roofs fall in, walls stand in ragged pieces, tall houses lose their tops; then grass, ivy or the dust of a barren land comes over the floors, the streets and the fields. Works on the finished field, so every shape there is falls in its own way. */
export function decay(site: Site): void {
  const { f, plan, town, used, land } = site
  const ruins = isDead(town) || outlived(town) || town.status.includes(STATUS.ruin)
  if (!ruins) {
    return
  }
  const end = ENDS[isDead(town) ? town.cause : CAUSE.fall] ?? PLAIN_END
  const barren = BARREN.has(town.cause)
  const { ox, oy } = f.frame
  const { i0, i1, j0, j1 } = f.clip
  for (let j = j0; j < j1; j++) {
    for (let i = i0, c = j * f.w + i0; i < i1; i++, c++) {
      const [x, row] = [i - ox, j - oy]
      const key = (x + 2048) * 4096 + row + 2048
      if (fallen(town, f.owner[c], plan.lots.length)) {
        breakCell(site, c, end, key)
        continue
      }
      if (!isDead(town) || used[c] === USED.free || f.owner[c] !== 0) {
        continue
      }
      /* The green comes in patches that spread, not as salt. */
      const patch = land.noise.fbm(x / 13 + 90, row / FORE / 13)
      if (patch + (unit(plan.seed, key) - 0.5) * 0.06 < smoothstep(0, 1, town.green) * 0.9 + 0.12) {
        const pickFrom = barren ? end.dust : GREENS
        f.matTop[c] = pickFrom[Math.floor(patch * 9) & 3]
        used[c] = barren ? used[c] : USED.free
      }
    }
  }
}

function breakCell(site: Site, c: number, end: End, key: number): void {
  const { f, plan, town, used } = site
  const owner = f.owner[c]
  const [i, row] = [c % f.w, (c / f.w) | 0]
  const high = f.top[c] - f.base[c]
  const stands = clamp(end.stands * (1 - WORN * town.green) * (0.55 + 0.9 * unit(plan.seed, 6100 + owner)), 0, 1)
  const u = unit(plan.seed, key)
  const barren = BARREN.has(town.cause)
  const dust = end.dust[hash32(plan.seed, key + 7) & 3]
  const over = !barren && u < town.green * 0.75 ? GREENS[hash32(plan.seed, key >> 1) & 3] : dust
  if (stands >= 0.97) {
    /* Whole still, but nobody sweeps it. */
    if (u < (barren ? 0.75 : 0.06 + town.green * 0.5)) {
      f.matTop[c] = over
    }
    return
  }
  const edge = f.owner[c - 1] !== owner || f.owner[c + 1] !== owner || f.owner[c - f.w] !== owner || (row + 1 < f.h && f.owner[c + f.w] !== owner)
  /* The break runs in steps two or three cells long, as courses of stone do. */
  const jag = unit(plan.seed, 9000 + (((i - f.frame.ox + 2048) / 3) | 0) * 512 + ((row - f.frame.oy + 2048) >> 1))
  const left = Math.round(high * clamp(stands * (0.45 + jag * 1.1), 0, 1))
  const tall = high > HIGH
  const top = f.base[c] + (edge ? left : tall ? Math.max(0, left - 3) : Math.min(left, u < 0.2 ? 1 : 0))
  f.top[c] = Math.min(f.top[c], Math.max(top, f.ground[c]))
  f.eave[c] = f.top[c]
  f.facing[c] = N_UP
  f.matTop[c] = edge && left > 1 && u > town.green * 0.6 ? f.matWall[c] : over
  const wall = unit(plan.seed, 12000 + owner * 64 + ((i >> 1) & 63))
  if (wall < end.burnt) {
    f.matWall[c] = dust
  } else if (!barren && wall > 1 - town.green * 0.45) {
    f.matWall[c] = IVY[hash32(plan.seed, owner + i) % IVY.length]
  }
  if (f.top[c] <= f.ground[c] && !barren) {
    used[c] = USED.free
  }
}
