/* Makes the universes a new Story may begin from, under public/universes. One command, in parallel processes, and resumable:
   bun scripts/make-universes.ts [--count 30] [--jobs 2] [--from 1001] */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { RULES_VERSION, SAVE_FORMAT } from '../src/save/format'
import { brewing } from '../src/story/ready/brew'
import { packMade, unpackMade } from '../src/story/ready/pack'
import { SHELF } from '../src/story/ready/ready.constants'
import type { ShelfIndex } from '../src/story/ready/shelf'
import { choose, traitsOf, type Candidate } from './universes/choose'

/* No more seeds are tried than so many for each that is wanted. */
const MOST_PER_ONE = 3

const root = join(import.meta.dir, '..')
const out = join(root, 'public', SHELF.folder)
/* What has been run is kept here, one seed a file, for as long as the rules stand. */
const work = join(root, 'out', `universes-r${RULES_VERSION}`)

function argOf(name: string, fallback: number): number {
  const at = process.argv.indexOf(name)
  return at < 0 ? fallback : Number(process.argv[at + 1])
}

const metaPath = (seed: number): string => join(work, `${seed}.json`)
const packedPath = (seed: number): string => join(work, `${seed}.dat`)

async function runSeed(seed: number): Promise<void> {
  const from = performance.now()
  const brew = brewing(seed)
  let step = brew.next()
  while (!step.done) {
    step = brew.next()
  }
  const made = step.value
  let candidate: Candidate = { seed, traits: null }
  if (made !== null) {
    writeFileSync(packedPath(seed), await packMade(made))
    /* Read back as the page reads it, so that what is kept is known to open. */
    const read = await unpackMade(new Uint8Array(readFileSync(packedPath(seed))))
    candidate = { seed, traits: traitsOf(read!) }
  }
  writeFileSync(`${metaPath(seed)}.part`, JSON.stringify(candidate))
  renameSync(`${metaPath(seed)}.part`, metaPath(seed))
  console.log(`seed ${seed}: ${candidate.traits === null ? 'no star' : JSON.stringify(candidate.traits)} in ${((performance.now() - from) / 1000).toFixed(0)} s`)
}

const tried = (): Candidate[] => readdirSync(work).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(work, f), 'utf8')) as Candidate)

/* Seeds in order until there are enough good ones to choose from. */
async function runAll(count: number, jobs: number, from: number): Promise<void> {
  const enough = (): boolean => {
    const run = tried()
    return choose(run, count).good >= count || run.filter((c) => c.traits !== null).length >= count * MOST_PER_ONE
  }
  let seed = from
  const lane = async (): Promise<void> => {
    while (!enough()) {
      const one = seed++
      if (existsSync(metaPath(one))) {
        continue
      }
      const child = Bun.spawn([process.execPath, import.meta.path, '--seed', String(one)], { stdout: 'inherit', stderr: 'inherit' })
      if ((await child.exited) !== 0) {
        throw new Error(`seed ${one} failed`)
      }
    }
  }
  await Promise.all(Array.from({ length: jobs }, lane))
}

function shelve(count: number): void {
  const { picked } = choose(tried(), count)
  rmSync(out, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })
  const universes = picked.map(({ seed, traits }) => {
    writeFileSync(join(out, `${seed}.dat`), readFileSync(packedPath(seed)))
    return { seed, file: `${seed}.dat`, stage: traits!.stage }
  })
  writeFileSync(join(out, SHELF.index), `${JSON.stringify({ format: SAVE_FORMAT, rules: RULES_VERSION, universes } satisfies ShelfIndex)}\n`)
  console.log(`${universes.length} universes under public/${SHELF.folder}`)
}

mkdirSync(work, { recursive: true })
const one = argOf('--seed', -1)
if (one >= 0) {
  await runSeed(one)
} else {
  const count = argOf('--count', 30)
  await runAll(count, argOf('--jobs', 2), argOf('--from', 1001))
  shelve(count)
}
