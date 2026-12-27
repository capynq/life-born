import { PLACED } from '../../glint/glint.constants'
import { hangNow, type GlintPorts } from '../../glint/onWorld'
import { placeBy } from '../../grow/places'
import { cellOn, MAP, placeOf } from '../../land/spot'
import type { FlightScene } from '../../play/flightScene'
import type { World } from '../../system/storySystem'
import type { Leads } from '../../touch/touch'
import { isFound, type Aim } from './goal'
import { OWN } from '../wish.constants'

type LedPorts = Pick<GlintPorts, 'flight' | 'finds' | 'since'> & { globes: Pick<GlintPorts['globes'], 'turnOf'> }
type MeantPorts = LedPorts & { globes: Pick<GlintPorts['globes'], 'placesOn'> }

const homeOn = ({ flight, finds }: LedPorts, w: World): number | null => finds.spotOn(flight.system.facts.planets[w.planet].slot, w.moon)

/* Where on the disc of that world the place lies that he goes for, in its radii: the landing ring stands there, wherever she is round it. Null where it has none, or that is turned away. */
function ledOn(ports: LedPorts, aim: Aim | null, w: World): { u: number; v: number } | null {
  const cell = aim === w ? homeOn(ports, w) : aim !== null && isFound(aim) && aim.world === w ? aim.cell : null
  if (cell === null) {
    return null
  }
  const { x, y, front } = placeOf(hangNow(ports, w), cell)
  return front && Math.hypot(x, y) < PLACED.rim ? { u: x, v: y } : null
}

/* What leads the hand's key, by the ring in space. */
export const leadsOf = (ports: Omit<LedPorts, 'flight'> & { scene: Pick<FlightScene, 'flight' | 'beacon'> }): Leads => ({
  get to() { return ports.scene.beacon?.to ?? null },
  on: (w) => ledOn({ ...ports, flight: ports.scene.flight }, ports.scene.beacon?.aim ?? null, w),
})

/* The cell of the ringed place, where he comes down on that world by `u` and `v` of its disc; undefined where he points at something else on it. */
export function meantOn(ports: MeantPorts, aim: Aim | null, w: World, u: number, v: number): number | undefined {
  if (aim === null || !isFound(aim) || aim.world !== w) {
    return undefined
  }
  const { flight, globes } = ports
  const hang = hangNow(ports, w)
  const off = (cell: number): number => {
    const at = placeOf(hang, cell)
    return at.front ? Math.hypot(at.x - u, at.y - v) : Infinity
  }
  const way = off(aim.cell)
  const home = homeOn(ports, w)
  if (way > OWN || (home !== null && off(home) < way)) {
    return undefined
  }
  const pointed = flight.needs.grown.has('eye') ? placeBy(globes.placesOn(w.id), Math.max(0, cellOn(hang, u, v)), MAP.cols) : null
  return pointed !== null && pointed.cell !== aim.cell && off(pointed.cell) < way ? undefined : aim.cell
}
