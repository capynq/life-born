import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { RefView } from './trace'

export const RAY_FIELDS = 8
export const F_ORDER = 0
export const F_R = 1
export const F_AZ = 2
export const F_LZ = 3
export const F_CAPTURED = 4
export const F_DEFLECTION = 5
export const F_JET_FRONT = 6
export const F_JET_BACK = 7

export interface GridSpec {
  w: number
  h: number
  cx: number
  cy: number
  size: number
  sub: number
  jetBand: number
}

export interface RayGrid {
  spec: GridSpec
  data: Float32Array
}

export function rayIndex(spec: GridSpec, x: number, y: number, p: number, q: number): number {
  return ((((y * spec.w + x) * spec.sub + q) * spec.sub) + p) * RAY_FIELDS
}

export async function traceGrid(spec: GridSpec, view: RefView, cacheFile: string, workers: number): Promise<RayGrid> {
  const total = spec.w * spec.h * spec.sub * spec.sub * RAY_FIELDS
  if (existsSync(cacheFile)) {
    const buf = readFileSync(cacheFile)
    if (buf.byteLength === total * 4) {
      return { spec, data: new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)) }
    }
  }
  const data = new Float32Array(total)
  const band = 4
  const jobs: { y0: number; y1: number }[] = []
  for (let y = 0; y < spec.h; y += band) {
    jobs.push({ y0: y, y1: Math.min(spec.h, y + band) })
  }
  const rowSize = spec.w * spec.sub * spec.sub * RAY_FIELDS
  let next = 0
  let done = 0
  const t0 = performance.now()
  await new Promise<void>((resolve) => {
    const pool = Array.from({ length: workers }, () => new Worker(new URL('./worker.ts', import.meta.url).href))
    const feed = (w: Worker) => {
      if (next >= jobs.length) {
        w.terminate()
        return
      }
      const job = jobs[next++]
      w.postMessage({ spec, view, y0: job.y0, y1: job.y1 })
    }
    for (const w of pool) {
      w.onmessage = (ev: MessageEvent<{ y0: number; data: Float32Array }>) => {
        data.set(ev.data.data, ev.data.y0 * rowSize)
        done++
        if (done % 10 === 0) {
          process.stdout.write(`\r  traced ${done}/${jobs.length} bands, ${((performance.now() - t0) / 1000).toFixed(0)} s`)
        }
        if (done === jobs.length) {
          process.stdout.write('\n')
          for (const p of pool) {
            p.terminate()
          }
          resolve()
          return
        }
        feed(w)
      }
      feed(w)
    }
  })
  writeFileSync(cacheFile, new Uint8Array(data.buffer))
  return { spec, data }
}
