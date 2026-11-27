import { classById, buildWorld, WORLD_CLASSES } from '../systems/world/classes'
import { buildLand } from '../systems/world/land'
import { landInputOf } from '../systems/world/landInput'
import { buildPartition, cellRegions } from '../systems/world/partition'
import type { Group, TickBenchOptions, TickBenchResult } from './worldLabTicks'

/* The land build by part (the world model's share: landInput, partition, cellRegions and the rest of buildLand), in us, from a built surface and climate: the tick bench's `land` mode, so it runs in bun and in a Web Worker alike. Each class and seed is built `replays` times after one untimed warm-up build. */
const PARTS = ['landInput', 'partition', 'cellRegions', 'buildLand', 'world'] as const

function stats(key: string, xs: number[]): Group {
  const s = xs.slice().sort((a, b) => a - b)
  const n = s.length
  const mean = s.reduce((a, b) => a + b, 0) / Math.max(1, n)
  return { key, n, mean, median: s[Math.floor(n / 2)] ?? 0, p90: s[Math.min(n - 1, Math.floor(n * 0.9))] ?? 0, max: s[n - 1] ?? 0 }
}

export function runLandBench(opts: TickBenchOptions): TickBenchResult {
  const t0 = performance.now()
  const classes = opts.classes ?? WORLD_CLASSES.map((c) => c.id)
  const times = new Map<string, number[]>()
  const push = (k: string, v: number): void => {
    const list = times.get(k) ?? []
    list.push(v * 1000)
    times.set(k, list)
  }
  let sink = 0
  for (const cls of classes) {
    for (const seed of opts.seeds) {
      const { surface, climate, kind } = buildWorld(classById(cls), seed)
      for (let rep = 0; rep <= opts.replays; rep++) {
        const a = performance.now()
        const input = landInputOf(surface, climate, kind.under)
        const b = performance.now()
        const partition = buildPartition(input.seed)
        const c = performance.now()
        sink += cellRegions(partition, input.cols, input.rows)[0]
        const d = performance.now()
        const land = buildLand(input, partition)
        const e = performance.now()
        sink += land.habList.length
        if (rep > 0) {
          const parts = [b - a, c - b, d - c, e - d, b - a + (c - b) + (e - d)]
          PARTS.forEach((p, i) => {
            push(`${cls}|${p}`, parts[i])
            push(`all|${p}`, parts[i])
          })
        }
      }
    }
  }
  const groups = [...times.entries()].map(([k, v]) => stats(k, v))
  return { mode: 'land', budget: 0, gapKb: 0, ticks: sink > -1 ? groups.length : 0, totalMs: performance.now() - t0, passes: 0, groups, digests: [], sequenceStable: true }
}
