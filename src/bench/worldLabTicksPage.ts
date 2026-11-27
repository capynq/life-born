import { clockInfo, runTickBench, type TickBenchOptions, type TickBenchResult } from './worldLabTicks'

/* `world-lab.html?bench=ticks`: the world tick bench with nothing drawn. `window.__worldLab.ticks(options, workerUrl?)` runs it in a Web Worker (this tree's, or another tree's worker module by URL) and `ticksMain(options)` on the page itself (for a CPU profile). With `auto=1` one alone run per class starts at once and its table is printed. */

interface Reply {
  ok: boolean
  clock: { isolated: boolean; stepUs: number }
  result?: TickBenchResult
  error?: string
}

function inWorker(opts: TickBenchOptions, url?: string): Promise<Reply> {
  const worker = url === undefined ? new Worker(new URL('./worldLabTicks.worker.ts', import.meta.url), { type: 'module' }) : new Worker(url, { type: 'module' })
  return new Promise((resolve) => {
    worker.onmessage = (e: MessageEvent<Reply>) => {
      worker.terminate()
      resolve(e.data)
    }
    worker.onerror = (e) => {
      worker.terminate()
      resolve({ ok: false, clock: { isolated: false, stepUs: -1 }, error: e.message })
    }
    worker.postMessage(opts)
  })
}

function table(r: TickBenchResult): string {
  const rows = r.groups.map((g) => `${g.key.padEnd(24)} n ${String(g.n).padStart(6)}  mean ${g.mean.toFixed(2).padStart(7)}  med ${g.median.toFixed(2).padStart(7)}  p90 ${g.p90.toFixed(2).padStart(7)}  max ${g.max.toFixed(1).padStart(7)}`)
  return [`${r.mode} budget ${r.budget} gap ${r.gapKb} KB: ${r.ticks} ticks, ${r.totalMs.toFixed(0)} ms`, ...rows].join('\n')
}

export function runTickBenchPage(host: HTMLElement, params: URLSearchParams): void {
  const out = document.createElement('pre')
  out.textContent = 'tick bench: idle'
  host.append(out)
  const api = {
    ticks: (opts: TickBenchOptions, url?: string) => inWorker(opts, url),
    ticksMain: (opts: TickBenchOptions) => ({ ok: true, clock: clockInfo(), result: runTickBench(opts) }),
  }
  Object.assign(window, { __worldLab: api })
  if (params.get('auto') === '1') {
    out.textContent = 'tick bench: running in a worker'
    void inWorker({ mode: 'alone', seeds: [1, 2, 3], replays: 3, budget: 4, worlds: 0, gapKb: 0 }).then((rep) => {
      out.textContent = rep.ok && rep.result !== undefined ? `clock ${JSON.stringify(rep.clock)}\n${table(rep.result)}` : `failed: ${rep.error ?? ''}`
    })
  }
}
