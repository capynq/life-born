import { Kind } from '../../../sim/bodies'
import type { Matter } from '../../sky/matter'
import { half } from '../../sky/view'
import { REACH, YEARS_PER_UNIT } from '../map.constants'

/* A star as it stands from her own. */
export interface Light {
  id: number
  /* The way to it over the box, in shares of a side, and how far that is in the universe's units. */
  du: number
  dv: number
  units: number
  suns: number
  kind: number
  /* She can jump to it. */
  open: boolean
}

/* A way from her star to another, through all that shines. */
export interface Way {
  home: Light
  to: Light
  lights: readonly Light[]
}

const SHINING = new Set<number>([Kind.Star, Kind.WhiteDwarf, Kind.NeutronStar, Kind.BlackHole])

/* What the way costs outside: as long as light needs. */
export const yearsOf = (units: number): number => Math.max(1, Math.round(units * YEARS_PER_UNIT))

/* What decides where she may go. */
export interface Knows {
  /* She can jump at all. */
  jumps: boolean
  /* She has jumped before: a star without a world is a sight worth the way now. */
  sights: boolean
  been(id: number): boolean
  /* It has a world to come down on. Asked only of stars near enough to matter. */
  worlds(id: number): boolean
}

/* All that shines, the nearest first. Open are the stars with worlds in reach, the few nearest of them in any case, and every star she has been at: there is always a way on, and always a way home. */
export function lightsRound(matter: Matter, homeId: number, knows: Knows): Light[] {
  const { now, period } = matter
  const home = matter.of(homeId)
  if (home < 0) {
    return []
  }
  const out: Light[] = []
  for (let i = 0; i < now.count; i++) {
    if (i !== home && SHINING.has(now.kind[i])) {
      const du = half(matter.u(i) - matter.u(home))
      const dv = half(matter.v(i) - matter.v(home))
      out.push({ id: now.id[i], du, dv, units: Math.hypot(du, dv) * period, suns: now.suns[i], kind: now.kind[i], open: false })
    }
  }
  out.sort((a, b) => a.units - b.units || a.id - b.id)
  if (knows.jumps) {
    openUp(out, knows)
  }
  return out
}

function openUp(lights: readonly Light[], { sights, been, worlds }: Knows): void {
  let peers = 0
  for (const light of lights) {
    if (light.kind !== Kind.Star) {
      continue
    }
    const near = light.units <= REACH.units
    const lives = (near || peers < REACH.nearest) && worlds(light.id)
    light.open = lives || (near && sights) || been(light.id)
    peers += lives ? 1 : 0
  }
}
