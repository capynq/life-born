import { afterAll, describe, expect, setDefaultTimeout, test } from 'bun:test'
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { gitAt } from '../scripts/land/git'
import { cover, owe, owed } from '../scripts/land/owed'
import { run } from '../scripts/lib/run'

/* The real verify over a throwaway repository: the full run of HEAD and the list of commits it settles, and what a quick run takes. */

const VERIFY = resolve(import.meta.dir, '../scripts/verify.ts')
const temp = realpathSync(mkdtempSync(join(tmpdir(), 'head-test-')))
setDefaultTimeout(120_000)
afterAll(() => rmSync(temp, { recursive: true, force: true }))

const env = { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_DIR: undefined, GIT_WORK_TREE: undefined, GIT_INDEX_FILE: undefined }

const holds = (name: string): string => `import { expect, test } from 'bun:test'\nimport { ${name} } from '../src/${name}'\ntest('${name} is positive', () => expect(${name}).toBeGreaterThan(0))\n`
const GOLDEN = "import { expect, test } from 'bun:test'\nimport { x } from '../src/sim/x'\ntest('short', () => expect(x).toBeGreaterThan(0))\ntest.skipIf(process.env.LONG_GOLDEN !== '1')('long', () => expect(x).toBeGreaterThan(0))\n"

async function repository(name: string) {
  const root = join(temp, name)
  const write = (file: string, text: string): void => {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), text)
  }
  const git = async (...args: string[]): Promise<string> => {
    const ran = await run(['git', ...args], { cwd: root, env })
    if (ran.code !== 0) throw new Error(ran.output)
    return ran.stdout.trim()
  }
  const commit = async (subject: string, files: Record<string, string>): Promise<string> => {
    for (const [file, text] of Object.entries(files)) write(file, text)
    await git('add', ...Object.keys(files))
    await git('commit', '-qm', subject)
    return git('rev-parse', 'HEAD')
  }
  mkdirSync(root, { recursive: true })
  await git('init', '-q', '-b', 'main')
  await git('config', 'user.name', 'tester')
  await git('config', 'user.email', 'tester@example.invalid')
  await commit('start', {
    'package.json': JSON.stringify({ scripts: { verify: `bun ${VERIFY}`, build: 'true' } }),
    'scripts/check.ts': 'export {}\n',
    'src/a.ts': 'export const a = 1\n',
    'src/b.ts': 'export const b = 1\n',
    'tests/a.test.ts': holds('a'),
    'tests/b.test.ts': holds('b'),
  })
  /* Its own temporary folder, or it would take the verify that runs this test for company and wait for it. */
  const own = join(temp, `${name}-tmp`)
  mkdirSync(own)
  const verify = (...args: string[]): ReturnType<typeof run> => run([process.execPath, VERIFY, ...args, '--nice', '0'], { cwd: root, env: { ...env, TMPDIR: own } })
  return { root, write, git, commit, verify }
}

describe('verify --head', () => {
  test('red names the failing test and the listed commit that touches what it imports; green empties the list', async () => {
    const { root, write, commit, verify } = await repository('head')
    const innocent = await commit('a grows', { 'src/a.ts': 'export const a = 2\n' })
    const guilty = await commit('b turns', { 'src/b.ts': 'export const b = -1\n' })
    await owe(gitAt(root), innocent)
    await owe(gitAt(root), guilty)
    write('src/b.ts', 'export const b = 5\n')

    const red = await verify('--head')
    expect(red.code).toBe(1)
    expect(red.output).toContain('failed: tests')
    expect(red.output).toContain('tests/b.test.ts: b is positive')
    expect(red.output.split('can have done it:\n')[1]).toContain('b turns')
    expect(red.output.split('can have done it:\n')[1]).not.toContain('a grows')
    expect((await owed(gitAt(root))).sort()).toEqual([innocent, guilty].sort())

    await commit('b back', { 'src/b.ts': 'export const b = 3\n' })
    const green = await verify('--head')
    expect(green.output).toContain('2 listed commits covered, 0 still owed')
    expect(green.code).toBe(0)
    expect(readdirSync(join(root, '.git/unverified'))).toEqual([])
  })

  test('a commit that came after the verified one stays owed, and a commit that is gone is forgotten', async () => {
    const { root, commit, git } = await repository('list')
    const first = await commit('first', { 'src/a.ts': 'export const a = 2\n' })
    const later = await commit('later', { 'src/a.ts': 'export const a = 3\n' })
    const at = gitAt(root)
    for (const hash of [first, later, 'f'.repeat(40)]) await owe(at, hash)
    expect((await owed(at)).sort()).toEqual([first, later].sort())
    expect(await cover(at, first)).toEqual([first])
    expect(await owed(at)).toEqual([later])
    await git('reset', '-q', '--hard', first)
    expect(await cover(at, first)).toEqual([])
  })
})

describe('verify --quick', () => {
  test('a file whose tests were only cut off at the time limit is run again alone, and passing there is said', async () => {
    const { commit, verify } = await repository('starved')
    const once = `import { existsSync, writeFileSync } from 'node:fs'\nimport { expect, test } from 'bun:test'\nimport { a } from '../src/a'\ntest('slow once', async () => {\n  if (!existsSync('${join(temp, 'ran')}')) {\n    writeFileSync('${join(temp, 'ran')}', '')\n    await Bun.sleep(3000)\n  }\n  expect(a).toBe(1)\n}, 500)\n`
    await commit('slow', { 'tests/slow.test.ts': once })
    writeFileSync(join(temp, 'starved-files'), 'src/a.ts\n')

    const ran = await verify('--quick', '--files', join(temp, 'starved-files'))
    expect(ran.output).toContain('FLAKY tests/slow.test.ts: slow once: timed out, then passed alone')
    expect(ran.output).toContain('tests   ok')
    expect(ran.code).toBe(0)
  })

  test('a sim change keeps its goldens long, beside the shards; a change elsewhere and one side of two do not', async () => {
    const { root, commit, verify } = await repository('quick')
    await commit('sim', { 'src/sim/x.ts': 'export const x = 1\n', 'tests/default-universe-golden.test.ts': GOLDEN })
    const list = (name: string, ...files: string[]): string => {
      writeFileSync(join(temp, name), `${files.join('\n')}\n`)
      return join(temp, name)
    }

    const sim = await verify('--quick', '--files', list('sim', 'src/sim/x.ts'))
    expect(sim.output).toContain('long    ok    2 pass')
    expect(sim.output).toContain('tests   none  0 of 3 files selected')
    expect(sim.output).toContain('build   ok')
    expect(sim.code).toBe(0)

    const page = await verify('--quick', '--files', list('page', 'src/a.ts'))
    expect(page.output).toContain('tests   ok    1 of 3 files')
    expect(page.output).toContain('long: not run')
    expect(page.output).toContain('build   ok')

    const beside = await verify('--quick', '--files', join(temp, 'sim'), '--beside', join(temp, 'page'))
    expect(beside.output).toContain('0 of 3 files selected')
    expect(beside.output).not.toContain('long    ok')
    expect(beside.output).toContain('build   ok')
    expect(beside.code).toBe(0)

    const full = await verify()
    expect(full.output).toContain('tests   ok    2 of 3 files')
    expect(full.output).toContain('long    ok    2 pass')
    expect(full.code).toBe(0)
    expect((await run(['git', 'status', '--porcelain'], { cwd: root, env })).stdout).toBe('')
  })
})
