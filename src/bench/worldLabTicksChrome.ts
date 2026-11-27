import { mkdirSync, rmdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import type { TickBenchOptions, TickBenchResult } from './worldLabTicks'

/* Headless Chrome for the world tick bench (worldLabTicksRun.ts): one page on world-lab.html?bench=ticks, a lock directory taken before Chrome starts and given back when it closes, and a CPU profile through the page's CDP session (the model then runs on the page, not in a worker). */

interface Reply {
  ok: boolean
  clock?: unknown
  result?: TickBenchResult
  error?: string
}

interface ProfileNode {
  id: number
  callFrame: { functionName: string; url: string; lineNumber: number }
  children?: number[]
}

interface CpuProfile {
  nodes: ProfileNode[]
  samples: number[]
  timeDeltas: number[]
}

async function takeLock(lock: string | undefined): Promise<void> {
  if (lock === undefined) {
    return
  }
  for (let i = 0; i < 60; i++) {
    try {
      mkdirSync(lock)
      return
    } catch {
      console.log(`waiting for ${lock}`)
      await new Promise((r) => setTimeout(r, 30_000))
    }
  }
  throw new Error(`lock ${lock} still held after 30 min`)
}

/* Inclusive and self time per function (name and file), each sample counted once per function on its stack. */
export function summarise(p: CpuProfile): { fn: string; selfMs: number; totalMs: number }[] {
  const parent = new Map<number, number>()
  const byId = new Map<number, ProfileNode>()
  for (const n of p.nodes) {
    byId.set(n.id, n)
    for (const c of n.children ?? []) {
      parent.set(c, n.id)
    }
  }
  const self = new Map<string, number>()
  const total = new Map<string, number>()
  const keyOf = (n: ProfileNode): string => `${n.callFrame.functionName || '(anon)'} ${(n.callFrame.url.split('/').pop() ?? '').replace(/\?.*$/, '')}:${n.callFrame.lineNumber + 1}`
  for (let i = 0; i < p.samples.length; i++) {
    const dt = (p.timeDeltas[i + 1] ?? 0) / 1000
    let id: number | undefined = p.samples[i]
    const seen = new Set<string>()
    let first = true
    while (id !== undefined) {
      const n = byId.get(id) as ProfileNode
      const k = keyOf(n)
      if (first) {
        self.set(k, (self.get(k) ?? 0) + dt)
        first = false
      }
      if (!seen.has(k)) {
        seen.add(k)
        total.set(k, (total.get(k) ?? 0) + dt)
      }
      id = parent.get(id)
    }
  }
  return [...total.entries()].map(([fn, totalMs]) => ({ fn, selfMs: self.get(fn) ?? 0, totalMs })).sort((a, b) => b.totalMs - a.totalMs)
}

export async function openSession(url: string, lock: string | undefined, chromePath: string | undefined) {
  await takeLock(lock)
  const release = (): void => {
    if (lock !== undefined) {
      rmdirSync(lock)
    }
  }
  const browser = await chromium.launch({ executablePath: chromePath ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true }).catch((e: unknown) => {
    release()
    throw e
  })
  const page = await browser.newPage()
  page.on('console', (m) => console.log(`[page] ${m.text()}`))
  page.on('pageerror', (e) => console.log(`[page error] ${e.message}`))
  await page.goto(`${url}/world-lab.html?bench=ticks`)
  await page.waitForFunction(() => (window as unknown as { __worldLab?: unknown }).__worldLab !== undefined, null, { timeout: 120_000 })
  return {
    run: (workerUrl: string | undefined, opts: TickBenchOptions): Promise<Reply> =>
      page.evaluate(([o, u]) => (window as unknown as { __worldLab: { ticks: (o: unknown, u?: string) => Promise<Reply> } }).__worldLab.ticks(o, u ?? undefined), [opts, workerUrl ?? null] as const),
    profile: async (opts: TickBenchOptions, out: string): Promise<void> => {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Profiler.enable')
      await cdp.send('Profiler.setSamplingInterval', { interval: 50 })
      await cdp.send('Profiler.start')
      await page.evaluate((o) => (window as unknown as { __worldLab: { ticksMain: (o: unknown) => unknown } }).__worldLab.ticksMain(o), opts)
      const { profile } = (await cdp.send('Profiler.stop')) as unknown as { profile: CpuProfile }
      const rows = summarise(profile)
      writeFileSync(out, JSON.stringify(rows.slice(0, 400), null, 1))
      writeFileSync(out.replace(/\.json$/, '.raw.json'), JSON.stringify(profile))
      console.log(`profile ${opts.mode}: top functions by inclusive ms (self ms)`)
      for (const r of rows.slice(0, 45)) {
        console.log(`${r.totalMs.toFixed(1).padStart(8)} ${r.selfMs.toFixed(1).padStart(8)}  ${r.fn}`)
      }
      await cdp.detach()
    },
    close: async (): Promise<void> => {
      await browser.close()
      release()
    },
  }
}
