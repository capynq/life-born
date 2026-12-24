import type { FrameData } from '../worker/protocol'
import type { BodyView } from './view'
import type { PickView } from './pick'

function columnsOf(size: number) {
  return {
    id: new Uint32Array(size),
    kind: new Uint8Array(size),
    x: new Float64Array(size),
    y: new Float64Array(size),
    radius: new Float32Array(size),
    flags: new Uint8Array(size),
    mass: new Float32Array(size),
    age: new Float32Array(size),
    life: new Float32Array(size),
    pairStage: new Uint8Array(size),
    pairMassA: new Float32Array(size),
    pairMassB: new Float32Array(size),
    pairSep: new Float32Array(size),
    sysId: new Int32Array(size),
    sysMask: new Uint32Array(size),
    sysCut: new Float32Array(size),
    sysForming: new Uint16Array(size),
    rogueIdx: new Uint8Array(size),
  }
}

type Columns = ReturnType<typeof columnsOf>

/* The first `count` of every column, so that a length tells how many bodies are kept. */
function viewsOf(all: Columns, count: number): Columns {
  return {
    id: all.id.subarray(0, count),
    kind: all.kind.subarray(0, count),
    x: all.x.subarray(0, count),
    y: all.y.subarray(0, count),
    radius: all.radius.subarray(0, count),
    flags: all.flags.subarray(0, count),
    mass: all.mass.subarray(0, count),
    age: all.age.subarray(0, count),
    life: all.life.subarray(0, count),
    pairStage: all.pairStage.subarray(0, count),
    pairMassA: all.pairMassA.subarray(0, count),
    pairMassB: all.pairMassB.subarray(0, count),
    pairSep: all.pairSep.subarray(0, count),
    sysId: all.sysId.subarray(0, count),
    sysMask: all.sysMask.subarray(0, count),
    sysCut: all.sysCut.subarray(0, count),
    sysForming: all.sysForming.subarray(0, count),
    rogueIdx: all.rogueIdx.subarray(0, count),
  }
}

/* The stores of one kept frame. They only grow; the views are made again when the count changes. */
interface Kept {
  all: Columns
  shown: Columns
}

function emptyKept(): Kept {
  const all = columnsOf(0)
  return { all, shown: all }
}

function sized(kept: Kept, count: number): Columns {
  if (kept.all.id.length < count) {
    kept.all = columnsOf(Math.max(count, kept.all.id.length * 2))
    kept.shown = viewsOf(kept.all, count)
  } else if (kept.shown.id.length !== count) {
    kept.shown = viewsOf(kept.all, count)
  }
  return kept.shown
}

/* Element by element: `set` would need a view of each of the frame's columns, made anew each tick. */
function fill(into: Columns, view: BodyView, frame: FrameData, n: number): void {
  for (let i = 0; i < n; i++) {
    into.x[i] = view.x[i]
    into.y[i] = view.y[i]
    into.id[i] = frame.id[i]
    into.kind[i] = frame.kind[i]
    into.radius[i] = frame.radius[i]
    into.flags[i] = frame.flags[i]
    into.mass[i] = frame.mass[i]
    into.age[i] = frame.age[i]
    into.life[i] = frame.life[i]
    into.pairStage[i] = frame.pairStage[i]
    into.pairMassA[i] = frame.pairMassA[i]
    into.pairMassB[i] = frame.pairMassB[i]
    into.pairSep[i] = frame.pairSep[i]
    into.sysId[i] = frame.sysId[i]
    into.sysMask[i] = frame.sysMask[i]
    into.sysCut[i] = frame.sysCut[i]
    into.sysForming[i] = frame.sysForming[i]
    into.rogueIdx[i] = frame.rogueIdx[i]
  }
}

/* Two sets of stores taken in turn: a snapshot stays whole until the second one after it, when its arrays are written again. */
export class PickSnapshots {
  private last = emptyKept()
  private spare = emptyKept()

  take(view: BodyView, frame: FrameData): PickView {
    const kept = this.spare
    this.spare = this.last
    this.last = kept
    const n = frame.count
    const into = sized(kept, n)
    fill(into, view, frame, n)
    return { count: n, ...into, pairs: view.pairs }
  }
}

const drawn = new PickSnapshots()

/* Frames are recycled by the worker once a newer one arrives, so picks against a kept frame need owned copies. The one reader of this pool is the frame intake's `drawn`, read within the tick that made it or, by the pointer, the one after. */
export function snapshotForPick(view: BodyView, frame: FrameData): PickView {
  return drawn.take(view, frame)
}
