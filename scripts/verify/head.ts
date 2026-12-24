import { join } from 'node:path'
import { loadGraph } from '../checks/graph'
import { changedBetween, COPY_ENV, copyOut, makeTemp, removeTemp } from '../land/freeze'
import { gitAt, isAncestor, Refusal, type Git } from '../land/git'
import { cover, owed } from '../land/owed'
import { onExit, run } from '../lib/run'
import { affectedTests } from './affected'
import { readReport, type Report } from './report'

/* verify --head: the full run over HEAD in a clean copy, while work in the tree goes on. Green, the commits it holds leave the list of those still owing a run; red, it says which of them can have done it. */

const short = (commit: string): string => commit.slice(0, 7)

const titled = async (git: Git, commit: string): Promise<string> => `  ${await git.run(['log', '-1', '--format=%h %s', commit])}`

/* The listed commits of `head` that changed something a failed test imports. All of them when a part failed that no test file answers for. */
export async function suspects(git: Git, copy: string, head: string, report: Report | null): Promise<string[]> {
  const listed: string[] = []
  for (const commit of await owed(git)) if (await isAncestor(git, commit, head)) listed.push(commit)
  const tests = [...new Set((report?.failures ?? []).flatMap((f) => f.file.split(' ')))].filter((f) => f.startsWith('tests/'))
  if (tests.length === 0 || report?.failed.some((part) => part === 'check' || part === 'build')) return listed
  const graph = loadGraph(copy)
  const out: string[] = []
  for (const commit of listed) {
    if (affectedTests(copy, tests, await changedBetween(git, `${commit}^`, commit), graph).length > 0) out.push(commit)
  }
  return out
}

async function said(git: Git, head: string, copy: string, report: Report | null): Promise<void> {
  const failures = (report?.failures ?? []).map((f) => `  ${f.file}: ${f.name.split('\n')[0]}`)
  const names = await suspects(git, copy, head, report)
  console.log(`\nfull run of ${short(head)} failed: ${report ? report.failed.join(', ') : 'it ended without a report'}`)
  if (failures.length > 0) console.log(failures.join('\n'))
  if (names.length === 0) console.log('no commit on the list touches what these import')
  else console.log(`commits with no full run yet that can have done it:\n${(await Promise.all(names.map((c) => titled(git, c)))).join('\n')}`)
}

export async function verifyHead(cwd: string, passOn: string[]): Promise<number> {
  const top = await run(['git', 'rev-parse', '--show-toplevel'], { cwd })
  if (top.code !== 0) throw new Refusal('refused: not in a git repository')
  const git = gitAt(top.stdout.trim())
  const temp = makeTemp(git.root)
  onExit(() => removeTemp(temp))
  try {
    const head = await git.run(['rev-parse', 'HEAD'])
    const index = join(temp, 'index')
    await git.run(['read-tree', head], { index })
    const copy = await copyOut(git, index, temp)
    const file = join(temp, 'report.json')
    console.log(`full run of ${short(head)} in a clean copy`)
    const ran = await run([process.execPath, 'run', 'verify', '--', '--report', file, ...passOn], { cwd: copy, show: true, env: COPY_ENV })
    if (ran.code !== 0) {
      await said(git, head, copy, readReport(file))
      return 1
    }
    const covered = await cover(git, head)
    console.log(`full run of ${short(head)} is green: ${covered.length} listed commits covered, ${(await owed(git)).length} still owed`)
    return 0
  } finally {
    removeTemp(temp)
  }
}
