import { clockInfo, runTickBench, type TickBenchOptions } from './worldLabTicks'

/* The tick bench in a Web Worker, where W3 will run the model: one message in (the options), one out (the result and the clock). */
self.onmessage = (e: MessageEvent<TickBenchOptions>) => {
  const clock = clockInfo()
  try {
    postMessage({ ok: true, clock, result: runTickBench(e.data) })
  } catch (err) {
    postMessage({ ok: false, clock, error: String(err) })
  }
}
