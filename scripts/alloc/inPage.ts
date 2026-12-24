import type { AllocMeter, MeteredPerformance, ProbeWindow, StoreMeter } from './pageWindow'

/* The parts of the allocation probe that run inside the page; each must be self-contained, as playwright sends its source. */

/* Before any module runs: the page's work and interval a frame, and what the JS heap grew by. */
export function watchFrames(limit: number): void {
  const w = window as ProbeWindow
  const meter: AllocMeter = { on: false, frames: 0, stamp: -1, busy: 0, grown: 0, used: 0, work: new Float64Array(limit), gap: new Float64Array(limit) }
  w.__alloc = meter
  const next = w.requestAnimationFrame.bind(window)
  w.requestAnimationFrame = (callback: FrameRequestCallback): number =>
    next((stamp: number) => {
      if (stamp !== meter.stamp) {
        if (meter.on && meter.stamp >= 0 && meter.frames < limit) {
          const used = (performance as MeteredPerformance).memory.usedJSHeapSize
          if (used > meter.used) {
            meter.grown += used - meter.used
          }
          meter.used = used
          meter.work[meter.frames] = meter.busy
          meter.gap[meter.frames] = stamp - meter.stamp
          meter.frames++
        }
        meter.stamp = stamp
        meter.busy = 0
      }
      const from = performance.now()
      callback(stamp)
      meter.busy += performance.now() - from
    })
}

/* The bytes of backing stores made from now on, and by whom: the heap sampler does not see them. */
export function watchStores(meanBytes: number): void {
  type Made = new (...args: unknown[]) => { byteLength: number } | { data: { byteLength: number } }
  const w = window as ProbeWindow
  const stores: StoreMeter = { bytes: 0, since: 0, after: meanBytes, sites: new Map<string, number>() }
  w.__stores = stores
  const Buffer = ArrayBuffer
  const note = (bytes: number): void => {
    stores.bytes += bytes
    stores.since += bytes
    if (stores.since < stores.after) {
      return
    }
    const at = (new Error().stack ?? '')
      .split('\n')
      .filter((line) => line.includes('/src/'))
      .slice(0, 2)
      .join('|')
    stores.sites.set(at, (stores.sites.get(at) ?? 0) + stores.since)
    stores.since = 0
    stores.after = -Math.log(1 - Math.random()) * meanBytes
  }
  const typed = Object.getPrototypeOf(Float64Array.prototype)
  const kinds = ['Float64Array', 'Float32Array', 'Int32Array', 'Uint32Array', 'Int16Array', 'Uint16Array', 'Int8Array', 'Uint8Array', 'Uint8ClampedArray', 'ArrayBuffer', 'ImageData']
  for (const name of kinds) {
    const proxy = new Proxy(Reflect.get(w, name) as Made, {
      construct(target, args, newTarget) {
        const made = Reflect.construct(target, args, newTarget) as InstanceType<Made>
        if (!(args[0] instanceof Buffer)) {
          note('byteLength' in made ? made.byteLength : made.data.byteLength)
        }
        return made
      },
    })
    Reflect.set(w, name, proxy)
  }
  const count = <T>(proto: object, method: string, size: (made: T) => number): void => {
    const kept = Reflect.get(proto, method) as (this: unknown, ...args: unknown[]) => T
    Reflect.set(proto, method, function (this: unknown, ...args: unknown[]) {
      const made = kept.apply(this, args)
      note(size(made))
      return made
    })
  }
  for (const method of ['slice', 'map', 'filter']) {
    count<ArrayBufferView>(typed, method, (made) => made.byteLength)
  }
  count<ArrayBuffer>(Buffer.prototype, 'slice', (made) => made.byteLength)
  for (const method of ['getImageData', 'createImageData']) {
    count<ImageData>(CanvasRenderingContext2D.prototype, method, (made) => made.data.byteLength)
  }
}
