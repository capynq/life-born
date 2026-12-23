import { existsSync } from 'node:fs'
import { holdSignals } from '../lib/run'
import { currentBranch, type Frozen } from './freeze'
import { Refusal, type Git } from './git'

/* The frozen tree as one commit on the branch it was frozen from. The branch moves only if it still stands at the frozen HEAD, and only the landed paths change in the index. */

const TRIES = 10
const PAUSE_MS = 200
export const UNREFRESHED_CODE = 3

/* The one refusal that comes after the commit is made. */
class Unrefreshed extends Refusal {
  override readonly code = UNREFRESHED_CODE
}

export interface Landed {
  made: string
  interrupted: boolean
}

async function signs(git: Git): Promise<boolean> {
  try {
    return (await git.run(['config', '--bool', 'commit.gpgsign'])) === 'true'
  } catch {
    return false
  }
}

async function refuseLocked(git: Git): Promise<string> {
  const lock = await git.run(['rev-parse', '--path-format=absolute', '--git-path', 'index.lock'])
  for (let i = 0; i < TRIES && existsSync(lock); i++) await Bun.sleep(PAUSE_MS)
  if (existsSync(lock)) throw new Refusal(`not landed: ${lock} is there (another git at work, or one that died). Nothing was committed.`)
  return lock
}

/* Where the branch and the named files stand, in one text. */
async function stateOf(git: Git, files: string[]): Promise<string> {
  const branch = await currentBranch(git)
  const head = await git.run(['rev-parse', 'HEAD'])
  return [branch, head, await git.run(['ls-files', '-s', '-z', '--', ...files])].join('\n')
}

/* The new error, or null once the step has gone through. */
async function retried(step: () => Promise<unknown>): Promise<Error | null> {
  let failed: Error | null = null
  for (let i = 0; i < TRIES; i++) {
    try {
      await step()
      return null
    } catch (error) {
      failed = error as Error
      await Bun.sleep(PAUSE_MS)
    }
  }
  return failed
}

const quoted = (text: string): string => `'${text.replaceAll("'", "'\\''")}'`

function unrefreshed(git: Git, frozen: Frozen, made: string, lock: string, why: Error): string {
  return [
    'LANDED, but the index needs repair',
    `Committed ${made.slice(0, 7)} on ${frozen.branch.replace('refs/heads/', '')}: do not land these files again. The index was not refreshed (${why.message})`,
    'Until it is, git shows these files as staged changes that would undo the commit:',
    ...frozen.files.map((f) => `  ${f}`),
    `Repair, once no other git is at work (delete ${lock} only if one died and left it):`,
    `  git -C ${quoted(git.root)} --literal-pathspecs reset -q HEAD -- ${frozen.files.map(quoted).join(' ')}`,
  ].join('\n')
}

export async function commit(git: Git, frozen: Frozen, messageFile: string): Promise<Landed> {
  const sign = (await signs(git)) ? ['-S'] : []
  const made = await git.run(['commit-tree', frozen.tree, '-p', frozen.head, ...sign, '-F', messageFile])
  const subject = (await git.run(['log', '-1', '--format=%s', made])).slice(0, 100)
  const before = await stateOf(git, frozen.files)
  const lock = await refuseLocked(git)
  if ((await stateOf(git, frozen.files)) !== before || !before.startsWith(`${frozen.branch}\n${frozen.head}\n`)) {
    throw new Refusal('not landed: HEAD, the branch or the staged state of the named files changed while waiting. Nothing was committed.')
  }
  /* From the ref's move to the index's refresh a Ctrl-C waits, and git runs out of its reach. */
  const release = holdSignals()
  let interrupted = false
  try {
    try {
      await git.run(['update-ref', '-m', `commit: ${subject}`, frozen.branch, made, frozen.head], { detached: true })
    } catch (error) {
      if ((await git.run(['rev-parse', frozen.branch], { detached: true })) !== made) throw error
    }
    const failed = await retried(() => git.run(['reset', '-q', made, '--', ...frozen.files], { detached: true }))
    if (failed) throw new Unrefreshed(unrefreshed(git, frozen, made, lock, failed))
  } finally {
    interrupted = release()
  }
  return { made, interrupted }
}
