import type { Flight } from '../../flight/flight'
import type { GlobeClient, Sheet } from '../../globes/globeClient'

/* From where the small picture of another world is lit. */
const SIDE = -2.4

/* A small picture of a world of this star, by its slot, lit from the side. */
export function sideWorld(globes: GlobeClient, { system: { worlds, facts } }: Flight, slot: number, r: number, time: number, nowS: number): Sheet | null {
  const w = worlds.find((k) => k.moon < 0 && facts.planets[k.planet]?.slot === slot)
  return w === undefined ? null : globes.world(w.id, r, SIDE, time, nowS, true)
}
