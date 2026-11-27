import { mkdirSync, openSync, readFileSync, writeFileSync, writeSync } from 'node:fs'
import { loadavg } from 'node:os'
import { resolve } from 'node:path'
import { deserialize, serialize } from 'node:v8'

/* Speed lockstep across source trees: every arm imports its own tree, so one process times them side by side under the same load.
ARMS=base=/tree/a,new=/tree/b[,twin=/tree/c] SEEDS=1,2,3 MARKS=1800,3600,5400,7200 OUT=dir MODE=track|marks
track (THREADS=6): one fresh universe per arm on its own trajectory, one step per arm in turn, the order rotated every step. Per WINDOW (600) game-s and arm: ms/step, bodies, stars, peak, steps with bodyRoom <= 0, rogues, rogue cap hits and profiler labels; at each mark a body hash, the galaxy records and a save in OUT.
marks (THREADS=0): each arm resumes its own save from track at each mark (FROM=base2=base times a second copy of a tree on another arm's save, the noise pair), takes WARM untimed steps, then STEPS steps in CHUNK-step turns with the order rotated every round.
PROBE=module.ts: its default export (dir, host, seed, arm) returns { observe(), measure(t) }; in track it is called outside the timing every step and at each window, in marks it is set up on each resumed arm and measured once at the mark (its setup may put an arm in a test-only mode, scripts/speedProbeWorlds.ts). Rows go to OUT/<mode>-s<seed>-t<threads>.jsonl; a summary prints per window and mark. */
const env = process.env
const mode = env.MODE ?? 'track'
const arms = (env.ARMS ?? '').split(',').filter((s) => s !== '').map((s, k) => (s.includes('=') ? s.split('=') : [`arm${k}`, s])).map(([name, dir]) => ({ name, dir: resolve(dir) }))
const seeds = (env.SEEDS ?? '1').split(',').map(Number)
const marks = (env.MARKS ?? '1800,3600,5400,7200').split(',').map(Number)
const threads = Number(env.THREADS ?? (mode === 'track' ? 6 : 0))
const outDir = resolve(env.OUT ?? 'speedlock')
const windowSecs = Number(env.WINDOW ?? 600)
const steps = Number(env.STEPS ?? 600)
const chunk = Number(env.CHUNK ?? 300)
const warm = Number(env.WARM ?? 300)
const from = new Map((env.FROM ?? '').split(',').filter((s) => s !== '').map((s) => s.split('=') as [string, string]))
const probeOf = env.PROBE === undefined ? null : ((await import(resolve(env.PROBE))).default as ProbeFactory)

interface Probe {
  observe(): void
  measure(t: number): Record<string, unknown>
}
type ProbeFactory = (dir: string, host: unknown, seed: number, arm: string) => Promise<Probe>
/* The arms' modules come from other trees, so their types stay loose here. */
interface Tree {
  SimHost: new (options: Record<string, unknown>) => any
  Profiler: new (clock: () => number) => any
  bodyStateHash: (bodies: unknown) => string
  Kind: Record<string, number>
  Flag: Record<string, number>
  cfg: any
  bodyRoom: (region: unknown) => number
  ledgerOf: (region: unknown) => { capHits: number; rogueSpawned: number }
  records: any
}
interface Run {
  name: string
  tree: Tree
  host: any
  region: any
  profiler: any
  probe: Probe | null
  ms: number
  steps: number
  peak: number
  room0: number
  capHits: number
}

const trees = new Map<string, Promise<Tree>>()
function treeOf(dir: string): Promise<Tree> {
  const known = trees.get(dir)
  if (known !== undefined) {
    return known
  }
  const r = (p: string): Promise<any> => import(resolve(dir, p))
  const tree = Promise.all([r('src/worker/simHost.ts'), r('src/bench/profiler.ts'), r('src/sim/stateHash.ts'), r('src/sim/bodies.ts'), r('src/config.ts'), r('src/features/dustCap.ts'), r('src/features/planetSystems/record.ts'), r('src/features/galaxyRecords/index.ts')]).then(
    ([host, prof, hash, bodies, cfg, cap, record, records]) => ({ SimHost: host.SimHost, Profiler: prof.Profiler, bodyStateHash: hash.bodyStateHash, Kind: bodies.Kind, Flag: bodies.Flag, cfg, bodyRoom: cap.bodyRoom, ledgerOf: record.ledgerOf, records }),
  )
  trees.set(dir, tree)
  return tree
}

function savePath(name: string, seed: number, t: number): string {
  return `${outDir}/${name}-s${seed}-${t}.v8`
}

async function start(arm: { name: string; dir: string }, seed: number, save: any): Promise<Run> {
  const tree = await treeOf(arm.dir)
  const host = new tree.SimHost(save === null ? { seed, threads } : { seed, threads, resume: { snapshot: save.snapshot, host: save.host } })
  if (save === null) {
    host.handle({ type: 'command', command: { type: 'bang' } })
  }
  const profiler = mode === 'track' ? new tree.Profiler(() => performance.now()) : null
  host.region.profiler = profiler
  const probe = probeOf === null ? null : await probeOf(arm.dir, host, seed, arm.name)
  return { name: arm.name, tree, host, region: host.region, profiler, probe, ms: 0, steps: 0, peak: 0, room0: 0, capHits: tree.ledgerOf(host.region).capHits }
}

function stepTimed(r: Run): void {
  const t = performance.now()
  r.region.step()
  r.ms += performance.now() - t
  r.steps++
  const n = r.region.bodies.count
  if (n > r.peak) {
    r.peak = n
  }
  if (r.tree.bodyRoom(r.region) <= 0) {
    r.room0++
  }
}

function census(r: Run): Record<string, number> {
  const { bodies } = r.region
  const { Kind, Flag } = r.tree
  let stars = 0
  let dust = 0
  let rogues = 0
  for (let i = 0; i < bodies.count; i++) {
    stars += bodies.kind[i] === Kind.Star ? 1 : 0
    dust += bodies.kind[i] === Kind.Dust ? 1 : 0
    rogues += (bodies.flags[i] & Flag.Rogue) !== 0 ? 1 : 0
  }
  return { bodies: bodies.count, stars, dust, rogues }
}

function windowRow(r: Run): Record<string, unknown> {
  const led = r.tree.ledgerOf(r.region)
  const prof = r.profiler === null ? {} : Object.fromEntries(r.profiler.snapshot().map((row: { label: string; ms: number }) => [row.label, +(row.ms / r.steps).toFixed(4)]))
  const row = { ms: +(r.ms / r.steps).toFixed(4), ...census(r), peak: r.peak, room0: r.room0, capHits: led.capHits - r.capHits, prof }
  Object.assign(r, { ms: 0, steps: 0, peak: 0, room0: 0, capHits: led.capHits })
  r.profiler?.reset()
  return row
}

function recordsOf(r: Run): Record<string, unknown> {
  const st = r.tree.records.galaxyRecordState(r.region)
  const established = st.records.filter((rec: { establishedAt: number }) => rec.establishedAt >= 0)
  const big = established.filter((rec: { stars: number }) => rec.stars >= r.tree.cfg.GALAXY_RECORDS.bigStars)
  return { records: st.records.length, established: established.length, big: big.length, digest: r.tree.records.galaxyRecordDigest(st) }
}

function sink(tag: string): (row: Record<string, unknown>) => void {
  mkdirSync(outDir, { recursive: true })
  const fd = openSync(`${outDir}/${tag}.jsonl`, 'w')
  return (row) => writeSync(fd, JSON.stringify(row) + '\n')
}

function summary(head: string, runs: Run[], ms: number[]): void {
  console.log(`${head} ` + runs.map((r, k) => `${r.name} ${ms[k].toFixed(3)}${k === 0 ? '' : ` (x${(ms[k] / ms[0]).toFixed(3)})`}`).join(' '))
}

function dispose(runs: Run[]): void {
  for (const r of runs) {
    r.region.solver.dispose?.()
  }
}

async function track(seed: number): Promise<void> {
  const out = sink(`track-s${seed}-t${threads}`)
  const runs = await Promise.all(arms.map((arm) => start(arm, seed, null)))
  out({ type: 'meta', mode, seed, threads, marks, load: loadavg()[0], arms: runs.map((r) => ({ name: r.name, dir: arms.find((a) => a.name === r.name)?.dir, limits: r.tree.cfg.LIMITS, rogueCap: r.tree.cfg.ROGUE.maxActive, theta: r.tree.cfg.GAME_SIM.theta })) })
  const dt = runs[0].region.config.dt
  const per = Math.round(windowSecs / dt)
  const at = new Set(marks.map((m) => Math.round(m / dt)))
  const last = Math.round(Math.max(...marks) / dt)
  const t0 = performance.now()
  for (let s = 1; s <= last; s++) {
    for (let k = 0; k < runs.length; k++) {
      stepTimed(runs[(s + k) % runs.length])
    }
    for (const r of runs) {
      r.probe?.observe()
    }
    const t = Math.round(s * dt)
    if (s % per === 0) {
      const rows = runs.map(windowRow)
      out({ type: 'window', t, load: +loadavg()[0].toFixed(1), wall: Math.round((performance.now() - t0) / 1000), ...Object.fromEntries(runs.map((r, k) => [r.name, { ...rows[k], probe: r.probe?.measure(t) }])) })
      summary(`seed ${seed} t ${t}`, runs, rows.map((row) => row.ms as number))
    }
    if (at.has(s)) {
      for (const r of runs) {
        out({ type: 'mark', t, arm: r.name, hash: r.tree.bodyStateHash(r.region.bodies), ...recordsOf(r) })
        writeFileSync(savePath(r.name, seed, t), serialize(r.host.takeSave()))
      }
    }
  }
  dispose(runs)
}

async function timeMarks(seed: number): Promise<void> {
  const out = sink(`marks-s${seed}-t${threads}`)
  for (const m of marks) {
    const runs = await Promise.all(arms.map((arm) => start(arm, seed, deserialize(readFileSync(savePath(from.get(arm.name) ?? arm.name, seed, m))))))
    for (const r of runs) {
      for (let i = 0; i < warm; i++) {
        r.region.step()
      }
    }
    for (let round = 0; round * chunk < steps; round++) {
      for (let k = 0; k < runs.length; k++) {
        const r = runs[(round + k) % runs.length]
        for (let i = 0; i < chunk; i++) {
          stepTimed(r)
        }
      }
    }
    const ms = runs.map((r) => r.ms / r.steps)
    out({ type: 'mark', t: m, load: +loadavg()[0].toFixed(1), ...Object.fromEntries(runs.map((r, k) => [r.name, { ms: +ms[k].toFixed(4), steps: r.steps, ...census(r), room0: r.room0, probe: r.probe?.measure(m) }])) })
    summary(`seed ${seed} mark ${m}`, runs, ms)
    dispose(runs)
  }
}

for (const seed of seeds) {
  await (mode === 'track' ? track(seed) : timeMarks(seed))
}
process.exit(0)
