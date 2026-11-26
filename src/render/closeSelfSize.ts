import type { CloseTarget } from './closeup'
import { NS_RADIUS_PX, WD_RADIUS_PX } from './closeRemnant'
import { holeShadowBasePx } from './holeSize'
import type { SelfFocus } from './closeSelfTypes'

export const HOLE_SHADOW_PX = 24
export const STAR_BASE_PX = 5
export const GIANT_BASE_PX = 10
export const PROTOSTAR_RING = 5
export const ROGUE_BASE_PX = 1
export const WD_BASE_PX = 1
export const NEUTRON_BASE_PX = 1
export const REMNANT_DEEP = 2

/* The close-up target of a body itself: how big it is on the map at Z0 and how big it ends up filling the view. A hole grows from its map size by its mass (holeSize) and ends at the shadow its close-up was tuned at, HOLE_SHADOW_PX; a protostar is framed so its disc fits. */
export function selfTarget(focus: Pick<SelfFocus, 'kind' | 'giant' | 'protostar' | 'disc' | 'mass'>, rogueBasePx = ROGUE_BASE_PX): CloseTarget {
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
      if (focus.giant) {
        return { basePx: GIANT_BASE_PX, ringOuter: 0 }
      }
      return { basePx: STAR_BASE_PX, ringOuter: focus.disc === null ? 0 : PROTOSTAR_RING }
  }
}
