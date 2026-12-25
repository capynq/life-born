import type { Light } from '../render/closeFrame'
import type { CloseBodyRig } from '../render/closeBodyRig'
import type { CloseRigs } from '../render/closeRigs'
import { aroundIn, lookOf, planetKey, systemKey } from '../render/closeSceneDraw'
import { rogueKey, rogueRig } from '../render/closeRogue'
import type { CloseInput } from '../render/closeTypes'
import { loneDiscOf } from '../render/birthDisc/loneBook'
import { habitabilityOf } from '../systems/habitability'
import { WORLDS_A_FRAME } from './systemWorlds.constants'

/* The system view's worlds as the close-up pictures them (LB-134): the same rig under the same key and from the same facts, so nothing changes when the wheel passes Z0. Worlds are asked for nearest system first, at most WORLDS_A_FRAME of them a frame, and made a step a frame inside CloseRigs' own budget. */
export class SystemWorlds {
  private readonly inputs = new Map<number, CloseInput | null>()
  private asked = 0

  constructor(private readonly rigs: CloseRigs, private readonly inputOf: (starId: number, time: number) => CloseInput | null, private readonly seedOf: (sysId: number) => number) {}

  beginFrame(): void {
    this.inputs.clear()
    this.asked = 0
  }

  readonly peek = (starId: number, planetIndex: number): CloseBodyRig | null => this.rigs.peek(planetKey(starId, planetIndex))

  /* A world torn away from its star takes its globe along. */
  passOn(starId: number, planetIndex: number, rogueId: number): void {
    this.rigs.passOn(planetKey(starId, planetIndex), rogueKey(rogueId))
  }

  /* The worlds of a star that ended go on round what it left, with their globes and their moons'. */
  passAll(starId: number, to: number): void {
    this.rigs.passAll(systemKey(starId), systemKey(to))
  }

  /* The globe of a giant alone with its disc, which its star's light has not left yet. */
  readonly lone = (id: number, light: Light, time: number): CloseBodyRig | null => {
    const giant = loneDiscOf(id)?.giant ?? null
    if (giant === null) {
      return null
    }
    const { planet, sysId } = giant
    const rig = rogueRig(this.rigs, id, false, { spec: planet, starSeed: this.seedOf(sysId), index: planet.index }, light, time)
    return rig?.ready === true ? rig : null
  }

  readonly rig = (starId: number, planetIndex: number, light: Light, time: number): CloseBodyRig | null => {
    if (this.asked >= WORLDS_A_FRAME) {
      return null
    }
    let input = this.inputs.get(starId)
    if (input === undefined) {
      input = this.inputOf(starId, time)
      this.inputs.set(starId, input)
    }
    const planet = input?.spec.planets.find((p) => p.index === planetIndex)
    if (input === null || planet === undefined) {
      return null
    }
    this.asked++
    const facts = input
    const state = habitabilityOf(planet, facts.mass, facts.pair)
    const rig = this.rigs.acquire(planetKey(starId, planetIndex), false, () => ({ planet, cls: state.cls, starSeed: facts.starSeed, seedIndex: planetIndex, tempK: state.tempK, look: lookOf(facts, planetIndex), home: facts.world?.(planetIndex)?.map, colony: facts.colony?.(planetIndex), around: aroundIn(facts, planet) }), light, time)
    return rig !== null && rig.ready ? rig : null
  }
}
