import { DEEP_MAX_PX, Z0, type CloseTarget } from './closeup'
import { WD_BASE_PX, WD_RADIUS_PX } from './closeRemnant'
import { holeShadowBasePx } from './holeSize'
import type { PairDisplay } from '../systems/pairDisplay'
import type { SelfFocus } from './closeSelfTypes'
import { pairReachPx, pairStanding } from './pairMotion'
import { pairDiscsAt, type PairFacts } from './sunFacts'
import { areTouching } from './touchingShape'
import { giantGrownOf, giantSizeAt, starBasePx } from './starSize'
import { shellOuter } from './swarmSize'

export const HOLE_SHADOW_PX = 24
/* A star or a giant inside a swarm's plates; a bare one has its own size (starSize.ts). */
export const STAR_BASE_PX = 5
export const GIANT_BASE_PX = 10
export const PROTOSTAR_RING = 5
export const ROGUE_BASE_PX = 1
export const NEUTRON_BASE_PX = 1
/* A neutron star close up, its light reaching half the view and more (owner, 2026-12-22: larger than before). */
export const NS_RADIUS_PX = 14
export const REMNANT_DEEP = 2

function swarmedTarget(dwarf: boolean, giant: boolean, pair: PairDisplay | null, life = 1, sun: PairFacts | undefined): CloseTarget {
  const whole = dwarf ? WD_BASE_PX : giant && pair === null ? STAR_BASE_PX + (GIANT_BASE_PX - STAR_BASE_PX) * giantGrownOf(life) : STAR_BASE_PX
  /* The plates are laid round A: in the close-up of B they are as many of its own radii as they come to. */
  const basePx = sun === undefined ? whole : sun.suns[sun.sun].base
  const held = sun === undefined ? whole : sun.suns[0].base
  const ringOuter = (shellOuter(held, pair) * held) / basePx
  const target = { basePx, ringOuter, deepPx: DEEP_MAX_PX / ringOuter }
  return dwarf ? { ...target, fixedPx: WD_RADIUS_PX } : target
}

/* Two that share a skin are looked at as one, from the middle of both, whichever the view is of. */
function touchingTarget(facts: PairFacts): CloseTarget {
  const { pair, sun, suns } = facts
  const standing = pairStanding(pair)
  const ringOuter = pairReachPx(standing, Z0, pairDiscsAt(facts)) / suns[sun].base
  return { basePx: suns[sun].base, ringOuter, deepPx: DEEP_MAX_PX / ringOuter }
}

/* The close-up target of a body itself: how big it is on the map at Z0 and how big it ends up filling the view. A hole grows from its map size by its mass (holeSize) and ends at the shadow its close-up was tuned at, HOLE_SHADOW_PX; a protostar is framed so its disc fits, a swarmed star or white dwarf so its plates do, and the wheel goes on until the plates themselves are DEEP_MAX_PX. */
export function selfTarget(focus: Pick<SelfFocus, 'kind' | 'giant' | 'protostar' | 'disc' | 'mass' | 'swarm'> & Partial<Pick<SelfFocus, 'age' | 'life' | 'pair'>>, rogueBasePx = ROGUE_BASE_PX): CloseTarget {
  if (focus.swarm !== undefined) {
    return swarmedTarget(focus.kind === 'whiteDwarf', focus.giant, focus.swarm.pair, focus.life, focus.pair)
  }
  switch (focus.kind) {
    case 'rogue':
      return { basePx: rogueBasePx, ringOuter: 0 }
    case 'hole':
      return { basePx: holeShadowBasePx(focus.mass), ringOuter: 0, fixedPx: HOLE_SHADOW_PX }
    case 'whiteDwarf':
      return { basePx: WD_BASE_PX, ringOuter: 0, fixedPx: WD_RADIUS_PX, deepPx: REMNANT_DEEP * WD_RADIUS_PX }
    case 'neutron':
      return { basePx: NEUTRON_BASE_PX, ringOuter: 0, fixedPx: NS_RADIUS_PX, deepPx: REMNANT_DEEP * NS_RADIUS_PX }
    default:
      if (focus.pair !== undefined) {
        if (areTouching(focus.pair.pair)) {
          return touchingTarget(focus.pair)
        }
        return { basePx: focus.pair.suns[focus.pair.sun].base, ringOuter: focus.disc === null ? 0 : PROTOSTAR_RING }
      }
      if (focus.giant) {
        return { basePx: giantSizeAt(focus.life ?? 1, focus.mass, Z0), ringOuter: 0 }
      }
      return { basePx: starBasePx(focus.mass, focus.age), ringOuter: focus.disc === null ? 0 : PROTOSTAR_RING }
  }
}
