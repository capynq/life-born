import type { BarnesHutGravity, SharedTreeArrays } from './barnesHut'

export interface SharedView {
  theta: number
  quadrupole: boolean
  leafSize: number
  tree: SharedTreeArrays
  outAx: Float64Array
  outAy: Float64Array
  due: Uint8Array
}

export interface HelperInit {
  type: 'init'
  index: number
  ctrl: Int32Array
  params: Float64Array
  view: SharedView
  spin: number
}

export const MAX_HELPERS = 9
export const DEFAULT_SPIN_LIMIT = 0
export const CTRL = { SEQ: 0, DONE: 1, READY: 2, FAILED: 3, STOP: 4, MODE: 5, NEXT: 6, LIMIT: 7, CHUNK: 8, LEAVES: 9 } as const
export const PARAM = { G: 0, EPS2: 1, PERIODIC: 2, SIZE: 3, CX: 4, CY: 5, MIXED: 6, TOP: 7 } as const
const PARAM_LENGTH = 8
const CTRL_LENGTH = CTRL.CHUNK + 2 * MAX_HELPERS
const START_LIMIT_MS = 10000
const WAIT_LIMIT_MS = 10000
const WAIT_SLICE_MS = 200
/* Leaves are handed out in small chunks from a shared counter, so a thread that wakes late or lands on a slow core takes fewer; each leaf is still solved whole by one thread, so the result does not depend on who solved it. */
const CHUNKS_PER_THREAD = 8

/* Claims chunks of work from the shared counter until none are left: items below LEAVES are tree leaves, the rest are massless receivers staged by the main thread. */
export function solveClaimed(ctrl: Int32Array, solver: BarnesHutGravity, G: number, eps2: number, ax: Float64Array, ay: Float64Array, dueMode: boolean): void {
  const limit = Atomics.load(ctrl, CTRL.LIMIT)
  const leaves = Atomics.load(ctrl, CTRL.LEAVES)
  const chunk = Math.max(1, Atomics.load(ctrl, CTRL.CHUNK))
  for (;;) {
    const from = Atomics.add(ctrl, CTRL.NEXT, chunk)
    if (from >= limit) {
      return
    }
    const to = Math.min(limit, from + chunk)
    if (from < leaves) {
      solver.solveRange(from, Math.min(to, leaves), G, eps2, ax, ay, dueMode)
    }
    if (to > leaves) {
      solver.solveFree(Math.max(from, leaves) - leaves, to - leaves, G, ax, ay)
    }
  }
}

export function hardwareCores(): number {
  return typeof navigator === 'undefined' ? 2 : (navigator.hardwareConcurrency ?? 2)
}

export function maxHelperCount(cores: number = hardwareCores()): number {
  return Math.min(MAX_HELPERS, Math.max(1, cores - 1))
}

export function defaultHelperCount(cores: number = hardwareCores()): number {
  return Math.min(6, Math.max(1, Math.min(3, cores - 2), cores - 4))
}

export function canUseGravityPool(): boolean {
  const scope = globalThis as { crossOriginIsolated?: boolean; window?: unknown }
  return (
    typeof SharedArrayBuffer !== 'undefined' &&
    typeof Atomics !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof scope.window === 'undefined' &&
    scope.crossOriginIsolated !== false
  )
}

export class GravityPool {
  dispatches = 0
  pooledEvaluations = 0
  private alive = true
  private closed = false
  private readonly helpers: number
  private readonly workers: Worker[]
  private readonly view: SharedView
  private readonly ctrl: Int32Array
  private readonly params: Float64Array
  private readonly startDeadline: number
  private readonly spinLimit: number

  private constructor(view: SharedView, ctrl: Int32Array, params: Float64Array, workers: Worker[], spinLimit: number) {
    this.view = view
    this.ctrl = ctrl
    this.params = params
    this.workers = workers
    this.helpers = workers.length
    this.spinLimit = spinLimit
    this.startDeadline = performance.now() + START_LIMIT_MS
  }

  static start(view: SharedView, helpers: number, spin: number = DEFAULT_SPIN_LIMIT): GravityPool | null {
    if (!canUseGravityPool() || helpers < 1) {
      return null
    }
    const count = Math.min(MAX_HELPERS, helpers)
    const spinLimit = Math.max(0, Math.floor(spin))
    const ctrl = new Int32Array(new SharedArrayBuffer(CTRL_LENGTH * Int32Array.BYTES_PER_ELEMENT))
    const params = new Float64Array(new SharedArrayBuffer(PARAM_LENGTH * Float64Array.BYTES_PER_ELEMENT))
    const workers: Worker[] = []
    try {
      for (let j = 0; j < count; j++) {
        const worker = new Worker(new URL('../worker/gravityHelper.worker.ts', import.meta.url), { type: 'module' })
        const init: HelperInit = { type: 'init', index: j, ctrl, params, view, spin: spinLimit }
        worker.postMessage(init)
        workers.push(worker)
        ;(worker as unknown as { unref?: () => void }).unref?.()
      }
    } catch {
      for (const worker of workers) {
        worker.terminate()
      }
      return null
    }
    return new GravityPool(view, ctrl, params, workers, spinLimit)
  }

  get helperCount(): number {
    return this.helpers
  }

  get ready(): boolean {
    return Atomics.load(this.ctrl, CTRL.READY) >= this.helpers
  }

  run(solver: BarnesHutGravity, G: number, eps2: number, dueMode = false, free = 0): boolean {
    if (!this.alive || !solver.matches(this.view)) {
      return false
    }
    if (!this.ready) {
      if (performance.now() > this.startDeadline) {
        this.alive = false
      }
      return false
    }
    const ctrl = this.ctrl
    const leaves = solver.leafTotal
    Atomics.store(ctrl, CTRL.NEXT, 0)
    Atomics.store(ctrl, CTRL.LEAVES, leaves)
    Atomics.store(ctrl, CTRL.LIMIT, leaves + free)
    Atomics.store(ctrl, CTRL.CHUNK, Math.max(1, Math.floor((leaves + free) / ((this.helpers + 1) * CHUNKS_PER_THREAD))))
    const box = solver.periodic
    this.params[PARAM.G] = G
    this.params[PARAM.EPS2] = eps2
    this.params[PARAM.PERIODIC] = box.on ? 1 : 0
    this.params[PARAM.SIZE] = box.size
    this.params[PARAM.CX] = box.cx
    this.params[PARAM.CY] = box.cy
    this.params[PARAM.MIXED] = solver.pairMixed ? 1 : 0
    this.params[PARAM.TOP] = solver.pairTop
    Atomics.store(ctrl, CTRL.MODE, dueMode ? 1 : 0)
    Atomics.store(ctrl, CTRL.DONE, 0)
    Atomics.add(ctrl, CTRL.SEQ, 1)
    Atomics.notify(ctrl, CTRL.SEQ)
    this.dispatches++
    solveClaimed(ctrl, solver, G, eps2, this.view.outAx, this.view.outAy, dueMode)
    if (!this.awaitDone() || Atomics.load(ctrl, CTRL.FAILED) !== 0) {
      this.alive = false
      return false
    }
    this.pooledEvaluations++
    return true
  }

  close(): void {
    if (this.closed) {
      return
    }
    this.closed = true
    this.alive = false
    Atomics.store(this.ctrl, CTRL.STOP, 1)
    Atomics.add(this.ctrl, CTRL.SEQ, 1)
    Atomics.notify(this.ctrl, CTRL.SEQ)
    for (const worker of this.workers) {
      worker.terminate()
    }
  }

  private awaitDone(): boolean {
    const ctrl = this.ctrl
    const target = this.helpers
    for (let spin = 0; spin < this.spinLimit; spin++) {
      if (Atomics.load(ctrl, CTRL.DONE) >= target) {
        return true
      }
    }
    const limit = performance.now() + WAIT_LIMIT_MS
    for (;;) {
      const seen = Atomics.load(ctrl, CTRL.DONE)
      if (seen >= target) {
        return true
      }
      if (performance.now() >= limit) {
        return false
      }
      Atomics.wait(ctrl, CTRL.DONE, seen, WAIT_SLICE_MS)
    }
  }
}
