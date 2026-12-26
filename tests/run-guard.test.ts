import { afterAll, describe, expect, setDefaultTimeout, test } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DEPTH_ENV, DIR_ENV, EXIT, GIB, GUARD_ENV } from '../scripts/guard/guard.constants'
import { run as child } from '../scripts/lib/run'

/* The guard over real processes, at small limits and with a budget of its own. Nothing here comes near filling the memory. */

const GUARD = resolve(import.meta.dir, '../scripts/guard.ts')
const LAND = resolve(import.meta.dir, '../scripts/land.ts')
const UNDER = resolve(import.meta.dir, '../scripts/guard/under')
const temp = realpathSync(mkdtempSync(join(tmpdir(), 'guard-test-')))
setDefaultTimeout(60_000)
afterAll(() => rmSync(temp, { recursive: true, force: true }))

/* Holds 300 MB and then waits, up to 10 s: it ends by itself if nothing ends it. */
const HOG = `
const held = []
for (let i = 0; i < 15; i++) held.push(new Uint8Array(20 * 1024 * 1024).fill(i + 1))
await Bun.sleep(10_000)
console.log(held.length)
`
const script = (name: string, text: string): string => {
  const file = join(temp, name)
  writeFileSync(file, text)
  return file
}
const hog = script('hog.ts', HOG)
/* Holds it for a second and ends well. */
const brief = script('brief.ts', HOG.replace('10_000', '1000'))
const DONE = /guard: done, \d+ s, at most [\d.]+ GB \(one process [\d.]+ GB\), \d+ at once\n$/

/* The guard this test itself runs under is left out of it, or the inner one would watch nothing. */
const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('npm_') && name !== GUARD_ENV && name !== DEPTH_ENV))

let made = 0
function budget() {
  const dir = join(temp, `budget-${++made}`)
  mkdirSync(dir)
  const env = { ...inherited, [DIR_ENV]: dir } as Record<string, string>
  const start = (args: string[], cwd = temp) => {
    const child = Bun.spawn([process.execPath, GUARD, ...args], { cwd, env, stdout: 'pipe', stderr: 'pipe' })
    const done = (async () => {
      const [code, out, err] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()])
      return { code, out, err }
    })()
    return { child, done }
  }
  const run = (args: string[], cwd = temp) => start(args, cwd).done
  const booked = (): string[] => (existsSync(join(dir, 'runs')) ? readdirSync(join(dir, 'runs')).filter((f) => f.endsWith('.json')) : [])
  return { dir, start, run, booked }
}

async function until(holds: () => boolean, ms = 10_000): Promise<void> {
  const by = Date.now() + ms
  while (!holds()) {
    if (Date.now() > by) throw new Error('waited in vain')
    await Bun.sleep(20)
  }
}

const gone = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return false
  } catch {
    return true
  }
}

const SMALL = ['--gb', '0.5', '--time', '30']

describe('bun run guard', () => {
  test('passes on the exit code and both streams, and frees its place', async () => {
    const { run, booked } = budget()
    const ran = await run([...SMALL, '--', 'sh', '-c', 'echo out; echo err >&2; exit 7'])
    expect(ran).toMatchObject({ code: 7, out: 'out\n' })
    expect(ran.err).toStartWith('err\nguard: done')
    expect(ran.err).toMatch(DONE)
    expect(booked()).toEqual([])
  })

  test('runs in the folder given, at nice 19', async () => {
    const { run } = budget()
    const ran = await run([...SMALL, 'sh', '-c', 'pwd; ps -o nice= -p $$'])
    expect(ran.out.split('\n').map((line) => line.trim())).toEqual([temp, expect.stringMatching(/^(19|20)$/), ''])
  })

  test('a command over its memory is killed, with the reason and 137', async () => {
    const { run, booked } = budget()
    const ran = await run(['--gb', '0.2', '--time', '30', process.execPath, hog])
    expect(ran.code).toBe(EXIT.memory)
    expect(ran.err).toContain('guard: killed the run')
    expect(ran.err).toContain('over its 0.2 GB')
    expect(ran.out).toBe('')
    expect(booked()).toEqual([])
  })

  test('of a runner over the memory the heaviest child goes first, and the runner reports it', async () => {
    const { run } = budget()
    /* Named as verify is: it tells of its child and ends by itself. */
    const runner = script('verify.ts', `const child = Bun.spawn([process.execPath, ${JSON.stringify(hog)}])\nconsole.log('child ended with', await child.exited)\n`)
    const ran = await run(['--gb', '0.2', '--time', '30', process.execPath, runner])
    expect(ran.out).toContain('child ended with 137')
    expect(ran.err).toContain('guard: killed pid')
    expect(ran.err).toContain('hog.ts')
    expect(ran.code).toBe(EXIT.memory)
  })

  test('a run with too many processes is killed at once with 137, long before it has started all it would', async () => {
    const { run } = budget()
    const pids = join(temp, 'many.pids')
    /* Sixty sleepers at most, none for longer than 10 s, and paced, so that a guard around this test stays far from its own count. */
    const many = script(
      'many.ts',
      `import { appendFileSync } from 'node:fs'
for (let i = 0; i < 60; i++) {
  appendFileSync(${JSON.stringify(pids)}, Bun.spawn(['sleep', '10']).pid + ' ')
  await Bun.sleep(50)
}
await Bun.sleep(5000)
`,
    )
    const ran = await run(['--procs', '10', ...SMALL, process.execPath, many])
    expect(ran.code).toBe(EXIT.memory)
    expect(ran.err).toMatch(/guard: killed the run: it held \d+ processes, over its 10\n/)
    const started = readFileSync(pids, 'utf8').trim().split(' ').map(Number)
    expect(started.length).toBeLessThan(30)
    await until(() => started.every(gone))
  })

  test('the fourth guard, one inside another, does not start', async () => {
    const { run } = budget()
    const again = [process.execPath, GUARD]
    const third = await run([...SMALL, ...again, ...again, 'echo', 'ran'])
    expect({ code: third.code, out: third.out }).toEqual({ code: 0, out: 'ran\n' })
    const fourth = await run([...SMALL, ...again, ...again, ...again, 'echo', 'ran'])
    expect({ code: fourth.code, out: fourth.out }).toEqual({ code: EXIT.refused, out: '' })
    expect(fourth.err).toContain('guard: not started: 3 guards stand around this one, and 3 is the most')
  })

  test('a command over its time is killed with 124', async () => {
    const { run } = budget()
    const ran = await run(['--time', '1', '--gb', '0.5', 'sleep', '10'])
    expect(ran.code).toBe(EXIT.time)
    expect(ran.err).toContain('longer than its 1 s')
  })

  test('a grandchild that left the group, and one left behind in it, are both ended', async () => {
    const { run } = budget()
    const pids = join(temp, 'left.pids')
    const parent = script(
      'left.ts',
      `import { writeFileSync } from 'node:fs'
const apart = Bun.spawn(['sleep', '10'], { detached: true, stdio: ['ignore', 'ignore', 'ignore'] })
const within = Bun.spawn(['sh', '-c', 'sleep 10 >/dev/null 2>&1 & echo $!'])
const orphan = Number(await new Response(within.stdout).text())
writeFileSync(${JSON.stringify(pids)}, apart.pid + ' ' + orphan)
await Bun.sleep(600)
apart.unref()
`,
    )
    const ran = await run([...SMALL, process.execPath, parent])
    expect(ran.err).toContain('ended 2 processes the command left running')
    expect(ran.code).toBe(0)
    const left = readFileSync(pids, 'utf8').split(' ').map(Number)
    await until(() => left.every(gone), 3000)
  })

  test('the same command in the same folder is refused while it runs, and waits when asked to', async () => {
    const { start, run, booked } = budget()
    const command = [...SMALL, 'sleep', '2']
    const first = start(command)
    await until(() => booked().length === 1)
    const second = await run(command)
    expect(second.code).toBe(EXIT.refused)
    expect(second.err).toContain('guard: not started: this command is already running in this folder')
    expect(second.err).toContain('`sleep 2`')
    expect(second.err.trimEnd().split('\n')).toHaveLength(1)
    const third = await run(['--wait', '20', ...command])
    expect(third.err).toContain('waiting up to 20 s')
    expect(third.code).toBe(0)
    expect((await first.done).code).toBe(0)
  })

  test('TERM ends the whole run and frees its place', async () => {
    const { start, booked, dir } = budget()
    const run = start([...SMALL, 'sh', '-c', 'sleep 10'])
    await until(() => booked().length === 1 && readFileSync(join(dir, 'runs', booked()[0]), 'utf8').includes('"child"'))
    const { child } = JSON.parse(readFileSync(join(dir, 'runs', booked()[0]), 'utf8')) as { child: number }
    run.child.kill('SIGTERM')
    expect((await run.done).code).toBe(143)
    expect(booked()).toEqual([])
    expect(gone(child)).toBe(true)
  })

  test('a signal reaches the command as a terminal would send it: a step that holds it is finished', async () => {
    const { start } = budget()
    const ready = join(temp, 'ready')
    const holder = script(
      'holder.ts',
      `import { writeFileSync } from 'node:fs'
import { holdSignals, run } from ${JSON.stringify(resolve(import.meta.dir, '../scripts/lib/run'))}
const release = holdSignals()
const apart = run(['sh', '-c', 'sleep 1; echo step done'], { detached: true })
writeFileSync(${JSON.stringify(ready)}, '')
process.stdout.write((await apart).stdout)
console.log('signalled', release())
`,
    )
    const run = start([...SMALL, process.execPath, holder])
    await until(() => existsSync(ready))
    run.child.kill('SIGINT')
    const ran = await run.done
    expect(ran.out).toBe('step done\nsignalled true\n')
    expect(ran.code).toBe(0)
  })

  test('a guard within a guard books nothing', async () => {
    const { run } = budget()
    const inner = [process.execPath, GUARD, '--gb', '19', 'sh', '-c', `ls "$${DIR_ENV}/runs"; exit 5`]
    const ran = await run([...SMALL, ...inner])
    expect(ran.code).toBe(5)
    expect(ran.out.trim().split('\n')).toHaveLength(1)
  })

  test('a child of verify or land over its own cap is killed, and says what it held', async () => {
    const ran = await child([process.execPath, hog], { maxBytes: 0.2 * GIB, timeout: 30 })
    expect(ran.overMemory).toBeGreaterThan(0.2 * GIB)
    expect(ran.code).toBe(137)
    expect(ran.timedOut).toBe(false)
  })

  test('its last line says how long the run took and the most it held', async () => {
    const { run } = budget()
    const ran = await run(['--gb', '1', '--time', '30', process.execPath, brief])
    expect(ran.code).toBe(0)
    expect(ran.err).toMatch(/at most 0\.3\d GB \(one process 0\.3\d GB\)/)
  })

  /* A sleeper that will not hear TERM, one in its group and one that left it: what a dead guard must not leave. */
  const stubborn = (name: string): { file: string; pids: () => number[] } => {
    const list = join(temp, `${name}.pids`)
    const file = script(
      `${name}.ts`,
      `import { writeFileSync } from 'node:fs'
const apart = Bun.spawn(['sleep', '20'], { detached: true, stdio: ['ignore', 'ignore', 'ignore'] })
const within = Bun.spawn(['sh', '-c', 'trap "" TERM INT HUP; exec sleep 20'], { stdio: ['ignore', 'ignore', 'ignore'] })
process.on('SIGTERM', () => {})
writeFileSync(${JSON.stringify(list)}, [process.pid, apart.pid, within.pid].join(' '))
await Bun.sleep(20_000)
`,
    )
    return { file, pids: () => (existsSync(list) ? readFileSync(list, 'utf8').split(' ').map(Number) : []) }
  }

  for (const signal of ['SIGKILL', 'SIGQUIT'] as const) {
    test(`a guard ended by ${signal} takes its run with it`, async () => {
      const { start, run, booked } = budget()
      const left = stubborn(`dies-${signal}`)
      const guarded = start([...SMALL, process.execPath, left.file])
      await until(() => left.pids().length === 3)
      await Bun.sleep(500)
      guarded.child.kill(signal)
      await until(() => left.pids().every(gone), 5000)
      expect((await run([...SMALL, 'true'])).code).toBe(0)
      expect(booked()).toEqual([])
    })
  }

  test('killed as a tool kills at its timeout, TERM then KILL to the group and the parent, it takes its run with it', async () => {
    const { dir } = budget()
    const left = stubborn('timed-out')
    const shell = Bun.spawn(['sh', '-c', '"$0" "$@"; true', process.execPath, GUARD, ...SMALL, process.execPath, left.file], {
      cwd: temp,
      env: { ...inherited, [DIR_ENV]: dir } as Record<string, string>,
      stdio: ['ignore', 'ignore', 'ignore'],
      detached: true,
    })
    await until(() => left.pids().length === 3)
    await Bun.sleep(500)
    process.kill(-shell.pid, 'SIGTERM')
    await Bun.sleep(500)
    process.kill(-shell.pid, 'SIGKILL')
    await until(() => left.pids().every(gone), 5000)
  })

  test('verify, land and a server are run as they are, with no booking and no cap of this guard', async () => {
    const { run, booked } = budget()
    const project = join(temp, 'project')
    mkdirSync(project)
    writeFileSync(join(project, 'package.json'), JSON.stringify({ scripts: { verify: `bun ${brief}`, dev: `bun ${brief}` } }))
    for (const name of ['verify', 'dev']) {
      const ran = await run(['--gb', '0.1', '--time', '30', process.execPath, 'run', name], project)
      expect(ran.code).toBe(0)
      expect(ran.out).toBe('15\n')
      expect(ran.err).not.toContain('guard:')
    }
    expect(booked()).toEqual([])
  })

  test('a script that needs more than the guard around it booked is told to run by itself', async () => {
    const { dir } = budget()
    const needs = script('needs.ts', `import { underGuard } from ${JSON.stringify(UNDER)}\nawait underGuard({ gb: 2, time: 30, wait: 0 })\nconsole.log('ran')\n`)
    const ran = Bun.spawnSync([process.execPath, GUARD, ...SMALL, process.execPath, needs], { cwd: temp, env: { ...inherited, [DIR_ENV]: dir, NODE_ENV: '' } as Record<string, string> })
    expect(ran.exitCode).toBe(EXIT.refused)
    expect(ran.stderr.toString()).toContain('needs 2 GB of its own and stands inside a guard of 0.5 GB')
    expect(ran.stdout.toString()).toBe('')
  })

  test('a script guarding itself under a name the command line steps aside for is started once more, never in a chain', async () => {
    const { dir } = budget()
    const folder = join(temp, 'own', 'scripts')
    mkdirSync(folder, { recursive: true })
    /* The script counts its starts and stops at the fourth, so a chain cannot grow from this test. */
    const self = join(folder, 'verify.ts')
    writeFileSync(
      self,
      `import { appendFileSync, readFileSync } from 'node:fs'
import { underGuard } from '${UNDER}'
appendFileSync('starts', 'x')
if (readFileSync('starts', 'utf8').length > 3) process.exit(9)
await underGuard({ gb: 0.5, time: 30, wait: 0, procs: 40 })
console.log('ran')
`,
    )
    const ran = Bun.spawnSync([process.execPath, self], { cwd: folder, env: { ...inherited, [DIR_ENV]: dir, NODE_ENV: '' } as Record<string, string> })
    expect({ code: ran.exitCode, out: ran.stdout.toString(), starts: readFileSync(join(folder, 'starts'), 'utf8') }).toEqual({ code: 0, out: 'ran\n', starts: 'xx' })
    expect(ran.stderr.toString()).toContain('guard: done')
  })

  test('no guard holds a landing: land inside one is refused before it does anything', async () => {
    const { dir } = budget()
    const ran = Bun.spawnSync([process.execPath, GUARD, ...SMALL, 'sh', '-c', '"$0" "$@"', process.execPath, LAND, '-F', 'message', 'file'], { cwd: temp, env: { ...inherited, [DIR_ENV]: dir, NODE_ENV: '' } as Record<string, string> })
    expect(ran.exitCode).toBe(1)
    expect(ran.stdout.toString()).toContain('refused: land runs by itself')
  })

  test('a landing freezes its files as they were at the call, then waits for the place', async () => {
    const { dir, start, booked } = budget()
    const repo = join(temp, 'repo')
    mkdirSync(repo)
    const env = { ...inherited, [DIR_ENV]: dir, NODE_ENV: '', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' } as Record<string, string>
    const git = (...args: string[]): string => Bun.spawnSync(['git', ...args], { cwd: repo, env }).stdout.toString()
    writeFileSync(join(repo, 'package.json'), JSON.stringify({ scripts: { verify: 'bun v.ts' } }))
    writeFileSync(join(repo, 'v.ts'), `import { underGuard } from ${JSON.stringify(UNDER)}\nawait underGuard({ gb: 0.2, time: 30, wait: 40 })\nconsole.log('verified', await Bun.file('work.txt').text())\n`)
    writeFileSync(join(repo, 'work.txt'), 'before')
    git('init', '-q', '-b', 'main')
    git('config', 'user.name', 'tester')
    git('config', 'user.email', 'tester@example.invalid')
    git('add', 'package.json', 'v.ts', 'work.txt')
    git('commit', '-qm', 'start')
    writeFileSync(join(repo, 'work.txt'), 'at the call')
    writeFileSync(join(temp, 'land-message'), 'land: work\n')
    /* Three runs are all the guard takes at once. */
    const held = [20, 21, 22].map((seconds) => start(['--gb', '0.1', '--time', '30', 'sleep', String(seconds)]))
    await until(() => booked().length === 3)
    const landing = Bun.spawn([process.execPath, LAND, '-F', join(temp, 'land-message'), 'work.txt'], { cwd: repo, env, stdout: 'pipe', stderr: 'pipe' })
    const out = new Response(landing.stdout).text()
    let said = ''
    const heard = (async () => {
      for await (const part of landing.stderr) said += new TextDecoder().decode(part)
    })()
    await until(() => said.includes('waiting up to 40 s'), 30_000)
    writeFileSync(join(repo, 'work.txt'), 'changed while queued')
    for (const run of held) run.child.kill('SIGTERM')
    expect(await landing.exited).toBe(1)
    await heard
    /* What was verified is the call's; the file that moved on is not committed unverified. */
    expect(await out).toContain('verified at the call\nrefused: changed since the freeze: work.txt')
    expect(git('show', 'HEAD:work.txt')).toBe('before')
  })

  test('words it does not know are not run', async () => {
    const { run } = budget()
    for (const args of [[], ['--gb'], ['--gb', 'much', 'true'], ['--fast', 'true']]) expect((await run(args)).code).toBe(EXIT.usage)
    expect((await run([...SMALL, 'no-such-program'])).code).toBe(EXIT.missing)
  })
})
