import { BarnesHutGravity } from '../sim/barnesHut'
import { CTRL, PARAM, type HelperInit } from '../sim/gravityPool'

const scope = self as unknown as { onmessage: ((event: MessageEvent<HelperInit>) => void) | null }

scope.onmessage = (event: MessageEvent<HelperInit>): void => {
  const { index, ctrl, params, view, spin: spinLimit } = event.data
  const solver = new BarnesHutGravity(view.theta, { quadrupole: view.quadrupole, leafSize: view.leafSize })
  solver.adoptShared(view)
  let seen = Atomics.load(ctrl, CTRL.SEQ)
  Atomics.add(ctrl, CTRL.READY, 1)
  Atomics.notify(ctrl, CTRL.READY)
  for (;;) {
    let current = Atomics.load(ctrl, CTRL.SEQ)
    for (let spin = 0; spin < spinLimit && current === seen; spin++) {
      current = Atomics.load(ctrl, CTRL.SEQ)
    }
    while (current === seen) {
      Atomics.wait(ctrl, CTRL.SEQ, seen)
      current = Atomics.load(ctrl, CTRL.SEQ)
    }
    seen = current
    if (Atomics.load(ctrl, CTRL.STOP) !== 0) {
      return
    }
    try {
      const box = solver.periodic
      box.on = params[PARAM.PERIODIC] !== 0
      box.size = params[PARAM.SIZE]
      box.cx = params[PARAM.CX]
      box.cy = params[PARAM.CY]
      solver.pairSoftening(params[PARAM.MIXED] !== 0, params[PARAM.TOP])
      solver.solveRange(
        ctrl[CTRL.CHUNK + 2 * index],
        ctrl[CTRL.CHUNK + 2 * index + 1],
        params[PARAM.G],
        params[PARAM.EPS2],
        view.outAx,
        view.outAy,
        Atomics.load(ctrl, CTRL.MODE) !== 0,
      )
    } catch {
      Atomics.store(ctrl, CTRL.FAILED, 1)
    }
    Atomics.add(ctrl, CTRL.DONE, 1)
    Atomics.notify(ctrl, CTRL.DONE)
  }
}
