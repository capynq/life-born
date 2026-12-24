import { expect, test } from 'bun:test'
import { cpSync } from 'node:fs'
import { join } from 'node:path'
import { checkRules, listGrowth, withTightList, type TreeGit } from '../../scripts/checks/rules'
import { LIST_FILE } from '../../scripts/checks/rules/limits.constants'
import { lets, long, move, ruleTrees, write } from './ruleTrees'

const { listed, tree } = ruleTrees('rules-land-')

const env = { ...process.env, GIT_DIR: undefined, GIT_WORK_TREE: undefined, GIT_INDEX_FILE: undefined, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' }

function gitIn(root: string): TreeGit {
  return {
    run: async (args, options = {}) => {
      const set = Object.fromEntries(Object.entries({ ...env, GIT_INDEX_FILE: options.index }).filter((pair): pair is [string, string] => pair[1] !== undefined))
      const ran = Bun.spawnSync(['git', ...args], { cwd: root, env: set })
      if (ran.exitCode !== 0) throw new Error(ran.stderr.toString())
      return ran.stdout.toString().trim()
    },
  }
}

test('the list that lands is written from the committed files, so no line of unlanded work goes with it', async () => {
  const repo = listed({ 'src/mine.ts': long('mine', 90), 'src/theirs.ts': long('theirs', 90) })
  const git = gitIn(repo)
  await git.run(['init', '-q'])
  /* Their file is in the list and not in what is committed. */
  await git.run(['add', 'src/mine.ts', LIST_FILE])
  const temp = tree({})
  const copy = join(temp, 'copy')
  cpSync(repo, copy, { recursive: true, filter: (from) => !from.endsWith('theirs.ts') && !from.includes('/.git') })
  write(copy, 'src/mine.ts', long('mine', 85))
  await git.run(['add', 'src/mine.ts'])
  const frozen = { tree: await git.run(['write-tree']), files: ['src/mine.ts'], temp, copy }
  expect(checkRules(copy).ok).toBeTrue()

  const tight = await withTightList(git, frozen)
  expect(tight.files).toEqual([LIST_FILE, 'src/mine.ts'])
  const committed = await git.run(['show', `${tight.tree}:${LIST_FILE}`])
  expect(committed).toContain('src/mine.ts mine 85')
  expect(committed).not.toContain('theirs')
  expect(await withTightList(git, tight)).toBe(tight)
})

test('nothing lands over a break the list does not allow', async () => {
  const copy = listed({ 'src/a.ts': long('one', 90) })
  write(copy, 'src/a.ts', long('one', 95))
  await expect(withTightList(gitIn(copy), { tree: '', files: [], temp: copy, copy })).rejects.toThrow('not landed')
})

/* A repository whose HEAD holds the files and their list, and the tree of what `change` makes of it, its list written by hand of the rules. */
async function growth(files: Record<string, string>, change: (repo: string) => void): Promise<string[]> {
  const repo = listed(files)
  const git = gitIn(repo)
  await git.run(['init', '-q'])
  await git.run(['add', '.'])
  await git.run(['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-qm', 'base'])
  change(repo)
  expect(checkRules(repo, { write: true, acceptNew: true }).ok).toBeTrue()
  await git.run(['add', '.'])
  return listGrowth(git, { head: await git.run(['rev-parse', 'HEAD']), tree: await git.run(['write-tree']) })
}

test('a line that is new or larger than in HEAD is told, with what to do', async () => {
  const told = await growth({ 'src/a.ts': long('one', 90), 'src/b.ts': lets(2) }, (repo) => {
    write(repo, 'src/a.ts', long('one', 95) + long('two', 96))
    write(repo, 'src/b.ts', lets(1))
  })
  expect(told).toEqual(['src/a.ts two: split it: 96 lines, the limit is 80', 'src/a.ts one: split it: 95 lines, the limit is 80, the list allows 90'])
})

test('a file git sees as renamed, a practice that changed files and a smaller number are no growth', async () => {
  const kept = `export const kept = 1\n${long('two', 100, 'kept()')}`
  const told = await growth({ 'src/a.ts': long('one', 90) + kept, 'src/b.ts': lets(2) }, (repo) => {
    move(repo, 'src/a.ts', 'src/deep/c.ts')
    write(repo, 'src/deep/c.ts', long('one', 90, 'g()') + kept)
    write(repo, 'src/b.ts', lets(1))
    write(repo, 'src/d.ts', lets(1))
  })
  expect(told).toEqual([])
})

test('a plain rename of a listed file is no growth though the list was not written, and the list that lands follows it', async () => {
  const repo = listed({ 'src/a.ts': long('one', 90) })
  const git = gitIn(repo)
  await git.run(['init', '-q'])
  await git.run(['add', '.'])
  await git.run(['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-qm', 'base'])
  move(repo, 'src/a.ts', 'src/deep/c.ts')
  await git.run(['add', '.'])
  const frozen = { head: await git.run(['rev-parse', 'HEAD']), tree: await git.run(['write-tree']), files: ['src/a.ts', 'src/deep/c.ts'], temp: tree({ keep: '' }), copy: repo }
  expect(await listGrowth(git, frozen)).toEqual([])
  const tight = await withTightList(git, frozen)
  const committed = await git.run(['show', `${tight.tree}:${LIST_FILE}`])
  expect(committed).toContain('src/deep/c.ts one 90')
  expect(committed).not.toContain('src/a.ts')
})

test('there is nothing to grow against while HEAD holds no list', async () => {
  const repo = listed({ 'src/a.ts': long('one', 90) })
  const git = gitIn(repo)
  await git.run(['init', '-q'])
  await git.run(['add', 'src'])
  await git.run(['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-qm', 'base'])
  await git.run(['add', '.'])
  expect(await listGrowth(git, { head: await git.run(['rev-parse', 'HEAD']), tree: await git.run(['write-tree']) })).toEqual([])
})
