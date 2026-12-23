import type { FrameData } from '../worker/protocol'
import type { BodyView } from './view'
import type { PickView } from './pick'

function copyOf(src: ArrayLike<number>, n: number): Float64Array {
  const out = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    out[i] = src[i]
  }
  return out
}

/* Frames are recycled by the worker once a newer one arrives, so picks against a kept frame need owned copies. */
export function snapshotForPick(view: BodyView, frame: FrameData): PickView {
  const n = frame.count
  return {
    count: n,
    id: frame.id.slice(0, n),
    kind: frame.kind.slice(0, n),
    x: copyOf(view.x, n),
    y: copyOf(view.y, n),
    radius: frame.radius.slice(0, n),
    flags: frame.flags.slice(0, n),
    mass: frame.mass.slice(0, n),
    age: frame.age.slice(0, n),
    life: frame.life.slice(0, n),
    pairStage: frame.pairStage.slice(0, n),
    pairMassA: frame.pairMassA.slice(0, n),
    pairMassB: frame.pairMassB.slice(0, n),
    pairSep: frame.pairSep.slice(0, n),
    sysId: frame.sysId.slice(0, n),
    sysMask: frame.sysMask.slice(0, n),
    sysCut: frame.sysCut.slice(0, n),
    sysForming: frame.sysForming.slice(0, n),
    rogueIdx: frame.rogueIdx.slice(0, n),
    pairs: view.pairs,
  }
}
