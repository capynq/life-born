import type { Surface } from '../../surface/types'
import { TERRAIN } from '../../surface/terrain'
import { TAU, unit } from '../relief/groundGrid'
import { volcanoesOf } from '../relief/groundLava'
import { groundKindOf } from '../relief/groundBake'
import { SALT, VENT } from './living.constants'

export interface Vent {
  key: number
  lon: number
  lat: number
}

const known = new WeakMap<Uint8Array, Vent[]>()

/* The volcanoes a world shows at work, the first `most` of them: found once for a ground. */
export function ventsOf(surface: Surface, most: number): readonly Vent[] {
  if (most <= 0) {
    return []
  }
  let all = known.get(surface.terrain)
  if (all === undefined) {
    all = findVents(surface)
    known.set(surface.terrain, all)
  }
  return all.slice(0, most)
}

/* The volcanoes of a ground: those its ground is made with on a lava world, else its highest peaks, away from each other and from the poles. */
function findVents(surface: Surface): Vent[] {
  const { seed, height, terrain, cols, rows } = surface
  const out: Vent[] = []
  const add = (lon: number, lat: number): void => {
    if (out.length < VENT.most && out.every((o) => Math.abs(Math.sin((o.lon - lon) / 2)) + Math.abs(o.lat - lat) > 0.6)) {
      out.push({ key: Math.imul(seed ^ SALT.vent, 31 + out.length), lon, lat })
    }
  }
  if (groundKindOf(surface) === 'lava') {
    volcanoesOf(seed).forEach(({ lon, lat }) => add(lon, lat))
    return out
  }
  const from = Math.floor(rows * 0.18)
  const cells = Array.from({ length: (rows - 2 * from) * cols }, (_, k) => k + from * cols).filter((c) => terrain[c] !== TERRAIN.deepWater && terrain[c] !== TERRAIN.shallowWater)
  cells.sort((a, b) => height[b] - height[a])
  for (const c of cells.slice(0, cols * 4)) {
    add((((c % cols) + 0.5) / cols - 0.5) * TAU, (0.5 - (Math.floor(c / cols) + 0.5) / rows) * Math.PI)
  }
  return out
}

/* How hard a vent works just now, 0 while it is quiet: it rises, holds and dies away once in every VENT.every seconds. */
export function workOf(vent: Vent, seconds: number): number {
  const clock = seconds / VENT.every + unit(vent.key, SALT.blow)
  const age = clock - Math.floor(clock)
  const edge = VENT.rises / VENT.every
  return age >= VENT.works ? 0 : Math.min(1, age / edge, (VENT.works - age) / (3 * edge))
}
