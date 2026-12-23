import { Flag } from '../sim/bodies'
import type { Camera } from '../render/camera'
import type { CloseBody, CloseTarget } from '../render/closeup'
import { rogueBasePx } from '../render/smallBodies'
import { selfTarget } from '../render/closeSelfSize'
import type { SelfFocus } from '../render/closeSelfTypes'
import { pairRoles, selfKindOf } from '../render/selfKind'
import { holdsSwarm } from '../render/swarmSize'
import { hostForming, hostsSystem } from '../systems'
import { pairAt } from '../systems/pairDisplay'
import { indexOfId, type SelectionView } from '../ui/selection'
import type { SimClient } from '../worker/client'
import type { FrameData } from '../worker/protocol'
import { SwarmIndex, type SwarmRows } from './civSwarms'
import { discPhaseOf, selfFocusOf } from './selfFocus'
import type { SelectionControl } from './selectionControl'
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

  focusAt(frame: FrameData, index: number, systemTime: number): SelfFocus | null {
    const focus = selfFocusOf({ seed: this.d.seed, specOf: (f, i) => this.d.lookup.hostAt(f, i), centres: this.d.centres }, frame, index, systemTime)
    return focus !== null && this.swarmed(frame, index) ? { ...focus, swarm: { pair: pairAt(this.d.seed, frame, index, focus.id) } } : focus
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

  targetAt(frame: FrameData, index: number): CloseTarget | null {
    const kind = selfKindOf(frame.kind[index], frame.flags[index])
    if (kind === null) {
      return null
    }
    const forming = kind === 'star' ? hostForming(frame, index) : 0
    const pair = kind === 'star' ? pairAt(this.d.seed, frame, index, frame.id[index]) : null
    const swarm = this.swarmed(frame, index) ? { pair } : undefined
    const focus = {
      kind: pair !== null && pairRoles(pair.stage).a === 'whiteDwarf' ? ('whiteDwarf' as const) : kind,
      giant: (frame.flags[index] & Flag.Giant) !== 0 && kind === 'star',
      mass: pair === null ? frame.mass[index] : pair.mA,
      age: frame.age[index],
      life: frame.life[index],
      ...(swarm === undefined ? {} : { swarm }),
      protostar: false,
      disc: forming === 0 ? null : discPhaseOf(this.d.lookup.hostAt(frame, index), forming),
    }
    const rogue = kind === 'rogue' ? this.d.lookup.hostAt(frame, index).planets[frame.rogueIdx[index]] : undefined
    return selfTarget(focus, rogue === undefined ? undefined : rogueBasePx(rogue))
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
    return { body: { starId: id, planetIndex: null, moonIndex: null }, index, hosts: hostsSystem(frame.kind[index], frame.sysId[index]) }
  }

  hosts(starId: number): boolean {
    const frame = this.d.client.latest
    const index = frame ? indexOfId(frame.id, frame.count, starId) : -1
    return frame !== null && index >= 0 && hostsSystem(frame.kind[index], frame.sysId[index])
  }

  /* A host star is dived when the camera follows it and frames its system: the next Enter goes into the star itself. */
  dived(subject: SelfSubject): boolean {
    const { camera, selection, lookup, flying } = this.d
    return selection.following && !selection.followsBody && !flying() && camera.framesSystem(lookup.systemAround(subject.body.starId))
  }
}
