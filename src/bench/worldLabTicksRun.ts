import { writeFileSync } from 'node:fs'
import type { TickBenchOptions, TickBenchResult } from './worldLabTicks'

/* Drives the world tick bench (worldLabTicks.ts) over arms (source trees) and rounds, alternating arms inside each round and rotating seeds between rounds, in bun or in headless Chrome (a Web Worker on world-lab.html?bench=ticks).
   bun src/bench/worldLabTicksRun.ts; env ENGINE=bun|chrome, ARMS=base=<tree>,new=<tree> (default: this tree), ROUNDS=3, REPLAYS=3, SEEDS=3, SETS=alone,gap,many,many4,tight,idle,pass,land (land: the land build by part), URL=http://127.0.0.1:5296 (chrome: the Vite root serves the first tree given as `.`; other trees by /@fs), LOCK=<dir> taken by mkdir before Chrome starts, CHROME_PATH, PROFILE=1 (chrome: a CPU profile of one alone run of PCLASSES, default desert,under, and one many run on the page, written next to OUT), FOUND=<year> founds the worlds there (default the model's FOUND_YEAR; the game's civs rise after a few Gyr), OUT=<file.json>. */

const env = process.env
const ENGINE = env.ENGINE ?? 'bun'
const ROUNDS = Number(env.ROUNDS ?? 3)
const REPLAYS = Number(env.REPLAYS ?? 3)
const SEEDS = Number(env.SEEDS ?? 3)
const SETS = (env.SETS ?? 'alone,gap,many,pass').split(',')
const OUT = env.OUT ?? 'world-ticks.json'
const GAP_KB = Number(env.GAP_KB ?? 4096)
const ARMS = (env.ARMS ?? `new=${process.cwd()}`).split(',').map((a) => {
  const [name, tree] = a.split('=')
  return { name, tree }
})

interface Run {
  arm: string
  round: number
  set: string
  load: string
  opts: TickBenchOptions
  clock?: unknown
  result?: TickBenchResult
  error?: string
}

function optionsOf(set: string, round: number): TickBenchOptions[] {
  const seeds = Array.from({ length: SEEDS }, (_, i) => 1 + i + round * SEEDS)
  const base = { seeds, replays: REPLAYS, worlds: 40, gapKb: 0, budget: 4, ...(env.FOUND === undefined ? {} : { found: Number(env.FOUND) }) }
  switch (set) {
    case 'alone':
      return [{ ...base, mode: 'alone', budget: 1 }]
    case 'gap':
      return [{ ...base, mode: 'alone', budget: 4, gapKb: GAP_KB }]
    case 'many':
      return [1, 4, 16].map((budget) => ({ ...base, mode: 'many', budget, gapKb: GAP_KB, seeds: [round], check: round === 0 && budget === 4 }))
    case 'many4':
      return [{ ...base, mode: 'many', budget: 4, gapKb: GAP_KB, seeds: [round] }]
    case 'tight':
      return [1, 4, 16].map((budget) => ({ ...base, mode: 'many', budget, seeds: [round] }))
    case 'idle':
      return [1, 4, 16].map((budget) => ({ ...base, mode: 'pass', budget, seeds: [round], replays: 1, idleMs: 16, maxPasses: 400 }))
    case 'land':
      return [{ ...base, mode: 'land', budget: 0, worlds: 0, seeds: seeds.map((x) => 1000 + x) }]
    case 'pass':
      return [4].map((budget) => ({ ...base, mode: 'pass', budget, gapKb: GAP_KB, seeds: [round], replays: 1 }))
    default:
      return []
  }
}

function load(): string {
  const p = Bun.spawnSync(['uptime'])
  return p.stdout.toString().trim().replace(/.*load averages?: /, '')
}

type Runner = (arm: { name: string; tree: string }, opts: TickBenchOptions) => Promise<{ clock?: unknown; result?: TickBenchResult; error?: string }>

async function bunRunner(): Promise<Runner> {
  const mods = new Map<string, typeof import('./worldLabTicks')>()
  for (const arm of ARMS) {
    mods.set(arm.name, (await import(`${arm.tree}/src/bench/worldLabTicks.ts`)) as typeof import('./worldLabTicks'))
  }
  return async (arm, opts) => {
    const m = mods.get(arm.name) as typeof import('./worldLabTicks')
    return { clock: m.clockInfo(), result: m.runTickBench(opts) }
  }
}

async function main(): Promise<void> {
  const runs: Run[] = []
  let close = async (): Promise<void> => {}
  let runner: Runner
  let profile: ((name: string, opts: TickBenchOptions) => Promise<void>) | null = null
  if (ENGINE === 'chrome') {
    const chrome = await import('./worldLabTicksChrome')
    const session = await chrome.openSession(env.URL ?? 'http://127.0.0.1:5296', env.LOCK, env.CHROME_PATH)
    close = session.close
    runner = (arm, opts) => session.run(arm.tree === ARMS[0].tree ? undefined : `/@fs${arm.tree}/src/bench/worldLabTicks.worker.ts`, opts)
    if (env.PROFILE === '1') {
      profile = (name, opts) => session.profile(opts, OUT.replace(/\.json$/, `.${name}.cpuprofile.json`))
    }
  } else {
    runner = await bunRunner()
  }
  try {
    if (profile !== null) {
      const found = env.FOUND === undefined ? {} : { found: Number(env.FOUND) }
      await profile('alone', { mode: 'alone', classes: (env.PCLASSES ?? 'desert,under').split(','), seeds: [1, 2, 3, 4, 5, 6], replays: 3, budget: 1, worlds: 0, gapKb: 0, ...found })
      await profile('many', { mode: 'many', seeds: [0], replays: 1, budget: 4, worlds: 40, gapKb: GAP_KB, ...found })
    }
    for (let round = 0; round < ROUNDS; round++) {
      for (const set of SETS) {
        for (const opts of optionsOf(set, round)) {
          const order = round % 2 === 0 ? ARMS : ARMS.slice().reverse()
          for (const arm of order) {
            const at = load()
            const r = await runner(arm, opts)
            runs.push({ arm: arm.name, round, set, load: at, opts, ...r })
            const all = r.result?.groups.find((g) => g.key === 'all|all' || g.key === 'pass')
            console.log(`${ENGINE} ${arm.name} r${round} ${set} b${opts.budget}: ${r.error ?? `${r.result?.ticks} ticks, mean ${all?.mean.toFixed(2)} us, ${r.result?.totalMs.toFixed(0)} ms`} (load ${at})`)
            writeFileSync(OUT, JSON.stringify({ engine: ENGINE, arms: ARMS, runs }, null, 1))
          }
        }
      }
    }
  } finally {
    await close()
  }
}

await main()
