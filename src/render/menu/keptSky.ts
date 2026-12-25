import type { Snapshot } from '../../engine/snapshot'
import { Kind } from '../../sim/bodies'
import { C } from '../palette'
import { starTone, toneInk } from '../stars'

/* What the menu keeps of a saved universe: where its gas, its stars and its peoples are, and nothing else. */
export interface KeptSky {
  /* The size of the box it repeats over; 0 when it has none yet. */
  period: number
  gas: Float32Array
  stars: Float32Array
  starInks: Uint8Array
  /* Where the living peoples began, as x, y pairs. */
  homes: Float32Array
}

const GAS: ReadonlySet<number> = new Set([Kind.Dust, Kind.DarkMatter])
const LIGHTS: ReadonlyMap<number, number | null> = new Map([
  [Kind.Star, null],
  [Kind.WhiteDwarf, C.starWhiteBlue],
  [Kind.NeutronStar, C.ice],
  [Kind.BlackHole, C.violet],
])

interface SavedCosmos {
  box?: { size: number }
}

interface SavedCivs {
  world?: { live: ArrayLike<number>; civs: readonly { home: number }[]; graph: { x: ArrayLike<number>; y: ArrayLike<number> } } | null
}

export function keptSkyOf(snapshot: Snapshot): KeptSky {
  const { count, arrays } = snapshot.bodies
  const gas: number[] = []
  const stars: number[] = []
  const starInks: number[] = []
  for (let i = 0; i < count; i++) {
    if (GAS.has(arrays.kind[i])) {
      gas.push(arrays.x[i], arrays.y[i])
    } else if (LIGHTS.has(arrays.kind[i])) {
      stars.push(arrays.x[i], arrays.y[i])
      starInks.push(LIGHTS.get(arrays.kind[i]) ?? toneInk(starTone(arrays.mass[i])))
    }
  }
  const { cosmos, civs } = snapshot.featureState as { cosmos?: SavedCosmos; civs?: SavedCivs }
  const world = civs?.world
  const homes: number[] = []
  if (world != null) {
    for (const id of Array.from(world.live)) {
      const light = world.civs[id].home
      homes.push(world.graph.x[light], world.graph.y[light])
    }
  }
  return { period: cosmos?.box?.size ?? 0, gas: Float32Array.from(gas), stars: Float32Array.from(stars), starInks: Uint8Array.from(starInks), homes: Float32Array.from(homes) }
}
