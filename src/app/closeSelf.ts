import { Flag } from '../sim/bodies'
import type { Camera } from '../render/camera'
import type { CloseBody, CloseTarget } from '../render/closeup'
import { planetRadiusPx } from '../render/planets'
import { selfTarget } from '../render/closeSelfSize'
import type { SelfFocus } from '../render/closeSelfTypes'
import { selfKindOf } from '../render/selfKind'
import { hostForming, hostsSystem } from '../systems'
import { indexOfId, type SelectionView } from '../ui/selection'
import type { SimClient } from '../worker/client'
import type { FrameData } from '../worker/protocol'
import { discPhaseOf, selfFocusOf } from './selfFocus'
import type { SelectionControl } from './selectionControl'
import type { WorldLookup } from './worldLookup'

export interface SelfCloseDeps {
  seed: number
  client: Pick<SimClient, 'latest'>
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

  constructor(deps: SelfCloseDeps) {
    this.d = deps
  }

  focusAt(frame: FrameData, index: number, systemTime: number): SelfFocus | null {
    return selfFocusOf({ seed: this.d.seed, specOf: (f, i) => this.d.lookup.hostAt(f, i), centres: this.d.centres }, frame, index, systemTime)
  }

  targetAt(frame: FrameData, index: number): CloseTarget | null {
    const kind = selfKindOf(frame.kind[index], frame.flags[index])
    if (kind === null) {
      return null
    }
    const forming = kind === 'star' ? hostForming(frame, index) : 0
    const focus = {
      kind,
      giant: (frame.flags[index] & Flag.Giant) !== 0 && kind === 'star',
      mass: frame.mass[index],
      protostar: false,
      disc: forming === 0 ? null : discPhaseOf(this.d.lookup.hostAt(frame, index), forming),
    }
    const rogue = kind === 'rogue' ? this.d.lookup.hostAt(frame, index).planets[frame.rogueIdx[index]] : undefined
    return selfTarget(focus, rogue === undefined ? undefined : planetRadiusPx(rogue.radiusEarth))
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
