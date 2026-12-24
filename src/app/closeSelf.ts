import { Flag } from '../sim/bodies'
import type { Camera } from '../render/camera'
import type { CloseBody, CloseTarget } from '../render/closeup'
import { rogueBasePx } from '../render/smallBodies'
import { selfTarget } from '../render/closeSelfSize'
import { framedWithDisc } from '../render/birthDisc/loneBook'
import type { SelfFocus } from '../render/closeSelfTypes'
import { selfKindOf } from '../render/selfKind'
import { holdsSwarm } from '../render/swarmSize'
import { hostForming, hostsSystem } from '../systems'
import type { SunIndex } from '../systems/pairStars'
import { indexOfId, type SelectionView } from '../ui/selection'
import type { SimClient } from '../worker/client'
import type { FrameData } from '../worker/protocol'
import { SwarmIndex, type SwarmRows } from './civSwarms'
import { discPhaseOf, pairFactsAt, platesHold, selfFocusOf } from './selfFocus'
import { starBody, type SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'

export interface SelfCloseDeps {
  seed: number
  client: Pick<SimClient, 'latest'> & { readonly swarms?: SwarmRows }
  camera: Camera
  selection: SelectionView
  selector: SelectionControl
  lookup: WorldLookup
  flying: () => boolean
  centres: () => readonly { cx: number; cy: number }[]
}

export interface SelfSubject {
  body: CloseBody
  index: number
  hosts: boolean
}

/* The close-up of a body itself, as opposed to one of a system's planets: which selected bodies have one, whether the ladder has them stop at the system view first (hosts do: a star, or a white dwarf with planets; a neutron star, hole or rogue planet go straight in), and what they are drawn from. */
export class SelfClose {
  private readonly d: SelfCloseDeps
  private readonly swarms = new SwarmIndex()

  constructor(deps: SelfCloseDeps) {
    this.d = deps
  }

  /* `sun`: which star of a pair, else the one that shines. */
  focusAt(frame: FrameData, index: number, sun?: SunIndex): SelfFocus | null {
    return selfFocusOf({ seed: this.d.seed, specOf: (f, i) => this.d.lookup.hostAt(f, i), centres: this.d.centres }, frame, index, sun, this.swarmed(frame, index))
  }

  /* Whether the body at a frame index has a swarm round it. */
  swarmed(frame: FrameData, index: number): boolean {
    if (!holdsSwarm(frame.kind[index])) {
      return false
    }
    if (this.d.client.swarms !== undefined) {
      this.swarms.sync(this.d.client.swarms)
    }
    return this.swarms.of(frame.id[index]) !== undefined
  }

  targetAt(frame: FrameData, index: number, sun?: SunIndex): CloseTarget | null {
    const kind = selfKindOf(frame.kind[index], frame.flags[index])
    if (kind === null) {
      return null
    }
    const forming = kind === 'star' ? hostForming(frame, index) : 0
    const plated = this.swarmed(frame, index)
    const pair = pairFactsAt(this.d.seed, frame, index, sun, plated)
    const star = pair === null ? null : pair.suns[pair.sun]
    const focus = {
      kind: star?.dwarf === true ? ('whiteDwarf' as const) : kind,
      giant: star?.giant ?? ((frame.flags[index] & Flag.Giant) !== 0 && kind === 'star'),
      mass: star?.mass ?? frame.mass[index],
      age: star?.age ?? frame.age[index],
      life: star?.life ?? frame.life[index],
      ...(pair === null ? {} : { pair }),
      ...(plated && platesHold(pair) ? { swarm: { pair: pair?.pair ?? null } } : {}),
      protostar: false,
      disc: forming === 0 ? null : discPhaseOf(this.d.lookup.hostAt(frame, index), forming),
    }
    const rogue = kind === 'rogue' ? this.d.lookup.hostAt(frame, index).planets[frame.rogueIdx[index]] : undefined
    return framedWithDisc(selfTarget(focus, rogue === undefined ? undefined : rogueBasePx(rogue)), frame.id[index])
  }

  subject(): SelfSubject | null {
    const { client, selection } = this.d
    const frame = client.latest
    const id = selection.id
    if (!frame || id === null || this.d.selector.planet !== null) {
      return null
    }
    const index = indexOfId(frame.id, frame.count, id)
    if (index < 0 || selfKindOf(frame.kind[index], frame.flags[index]) === null) {
      return null
    }
    return { body: starBody(id, this.d.selector.sun), index, hosts: hostsSystem(frame.kind[index], frame.sysId[index]) }
  }

  hosts(starId: number): boolean {
    const frame = this.d.client.latest
    const index = frame ? indexOfId(frame.id, frame.count, starId) : -1
    return frame !== null && index >= 0 && hostsSystem(frame.kind[index], frame.sysId[index])
  }
}
