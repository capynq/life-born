import { blankRay, traceRef, type RefView } from './trace'
import { RAY_FIELDS, type GridSpec } from './rays'

interface Job {
  spec: GridSpec
  view: RefView
  y0: number
  y1: number
}

const port = self as unknown as Worker

port.onmessage = (ev: MessageEvent<Job>) => {
  const { spec, view, y0, y1 } = ev.data
  const sub = spec.sub
  const scale = spec.size / (3 * Math.sqrt(3))
  const rows = y1 - y0
  const data = new Float32Array(rows * spec.w * sub * sub * RAY_FIELDS)
  const ray = blankRay()
  const plain: RefView = { ...view, jet: null }
  let o = 0
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < spec.w; x++) {
      for (let q = 0; q < sub; q++) {
        for (let p = 0; p < sub; p++) {
          const dx = x + (p + 0.5) / sub - spec.cx
          const dy = y + (q + 0.5) / sub - spec.cy
          const a = dx / scale
          const beta = -dy / scale
          const near = view.jet !== null && Math.abs(a) < spec.jetBand
          traceRef(near ? view : plain, a, beta, ray)
          data[o] = ray.order
          data[o + 1] = ray.r
          data[o + 2] = ray.azimuth
          data[o + 3] = ray.lz
          data[o + 4] = ray.captured ? 1 : 0
          data[o + 5] = ray.deflection
          data[o + 6] = ray.jetFront
          data[o + 7] = ray.jetBack
          o += RAY_FIELDS
        }
      }
    }
  }
  port.postMessage({ y0, data }, [data.buffer])
}
