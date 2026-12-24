import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isAncestor, succeeds, type Git } from './git'

/* The commits that have had no full run yet: one file a commit inside the git folder, so that a landing and a run in the background never write the same thing. */

const FOLDER = 'unverified'

async function folder(git: Git): Promise<string> {
  return join(await git.run(['rev-parse', '--path-format=absolute', '--git-common-dir']), FOLDER)
}

export async function owe(git: Git, commit: string): Promise<void> {
  const at = await folder(git)
  mkdirSync(at, { recursive: true })
  writeFileSync(join(at, commit), '')
}

/* Newest first. A commit that is no longer in the repository is forgotten. */
export async function owed(git: Git): Promise<string[]> {
  const at = await folder(git)
  if (!existsSync(at)) return []
  const known: string[] = []
  for (const name of readdirSync(at)) {
    if (await succeeds(git, ['cat-file', '-e', `${name}^{commit}`])) known.push(name)
    else rmSync(join(at, name), { force: true })
  }
  if (known.length === 0) return []
  return (await git.run(['log', '--no-walk=sorted', '--format=%H', ...known])).split('\n')
}

/* A green full run of `verified` covers every listed commit it holds. */
export async function cover(git: Git, verified: string): Promise<string[]> {
  const at = await folder(git)
  const covered: string[] = []
  for (const commit of await owed(git)) {
    if (!(await isAncestor(git, commit, verified))) continue
    rmSync(join(at, commit), { force: true })
    covered.push(commit)
  }
  return covered
}
