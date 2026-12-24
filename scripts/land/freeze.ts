import { existsSync, lstatSync, mkdtempSync, realpathSync, rmSync, symlinkSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { isAncestor, Refusal, type Git } from './git'

/* HEAD plus exactly the named files, taken through a temporary index into a clean copy outside the repository. */

/* What a run inside a copy must not inherit from the run that made it. */
export const COPY_ENV = { GIT_DIR: undefined, GIT_WORK_TREE: undefined, GIT_INDEX_FILE: undefined, INIT_CWD: undefined, npm_config_local_prefix: undefined }

export interface Frozen {
  head: string
  branch: string
  tree: string
  files: string[]
  temp: string
  copy: string
}

export async function currentBranch(git: Git): Promise<string> {
  try {
    return await git.run(['symbolic-ref', '-q', 'HEAD'])
  } catch {
    throw new Refusal('refused: HEAD is detached, check a branch out first')
  }
}

async function refuseHalfDone(git: Git): Promise<void> {
  for (const mark of ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply']) {
    const path = await git.run(['rev-parse', '--path-format=absolute', '--git-path', mark])
    if (existsSync(path)) throw new Refusal(`refused: ${mark} is there, finish that first`)
  }
}

const listOf = (text: string): string[] => text.split('\0').filter((f) => f !== '')

export const changedBetween = async (git: Git, a: string, b: string): Promise<string[]> => listOf(await git.run(['diff-tree', '-r', '--name-only', '--no-renames', '-z', a, b]))

function present(path: string): boolean {
  try {
    lstatSync(path)
    return true
  } catch {
    return false
  }
}

/* The tree of `head` with the named files as they are on disk now, built in the index file `index`. */
async function treeOf(git: Git, head: string, files: string[], index: string): Promise<string> {
  await git.run(['read-tree', head], { index })
  const inHead = new Set(listOf(await git.run(['ls-tree', '-r', '--name-only', '-z', head, '--', ...files])))
  const addable = files.filter((f) => inHead.has(f) || present(join(git.root, f)))
  /* `git add --all` with no path would take the whole working tree. */
  if (addable.length > 0) await git.run(['add', '--all', '--', ...addable], { index })
  return git.run(['write-tree'], { index })
}

const entryOf = async (git: Git, file: string, index?: string): Promise<string> =>
  listOf(await git.run(['ls-files', '-s', '-z', '--', file], { index }))
    .filter((entry) => entry.slice(entry.indexOf('\t') + 1) === file)
    .join('\n')

/* Staged content that is neither HEAD's nor the working file's would be lost when the index is refreshed. */
async function refuseOtherStaged(git: Git, files: string[], index: string): Promise<void> {
  const staged = listOf(await git.run(['diff', '--cached', '--name-only', '--no-renames', '-z', '--', ...files])).filter((f) => files.includes(f))
  const other: string[] = []
  for (const file of staged) if ((await entryOf(git, file)) !== (await entryOf(git, file, index))) other.push(file)
  if (other.length > 0) throw new Refusal(`refused: staged content that is neither HEAD nor the working file in ${other.join(', ')}: git add or git reset them first`)
}

export function makeTemp(root: string): string {
  const temp = realpathSync(mkdtempSync(join(tmpdir(), 'land-')))
  if (temp.startsWith(realpathSync(root) + sep)) throw new Refusal('refused: the temporary folder is inside the repository')
  return temp
}

/* The link to node_modules goes first, so that no removal can ever walk through it. */
function removeCopy(temp: string): void {
  try {
    unlinkSync(join(temp, 'copy', 'node_modules'))
  } catch {}
  rmSync(join(temp, 'copy'), { recursive: true, force: true })
}

export function removeTemp(temp: string): void {
  removeCopy(temp)
  rmSync(temp, { recursive: true, force: true })
}

/* The files of an index as a clean copy in `temp`, in place of any copy already there. */
export async function copyOut(git: Git, index: string, temp: string): Promise<string> {
  const copy = join(temp, 'copy')
  removeCopy(temp)
  await git.run(['checkout-index', '-a', `--prefix=${copy}${sep}`], { index })
  const modules = join(git.root, 'node_modules')
  if (existsSync(modules)) symlinkSync(realpathSync(modules), join(copy, 'node_modules'))
  return copy
}

export async function freeze(git: Git, files: string[], temp: string): Promise<Frozen> {
  await refuseHalfDone(git)
  const branch = await currentBranch(git)
  const head = await git.run(['rev-parse', 'HEAD'])
  const index = join(temp, 'index')
  const tree = await treeOf(git, head, files, index)
  await refuseOtherStaged(git, files, index)
  const changed = await changedBetween(git, head, tree)
  const unchanged = files.filter((f) => !changed.includes(f))
  if (unchanged.length > 0) throw new Refusal(`refused: no change over HEAD in ${unchanged.join(', ')}`)
  const unnamed = changed.filter((f) => !files.includes(f))
  if (unnamed.length > 0) throw new Refusal(`refused: this would also change files that were not named: ${unnamed.join(', ')}`)
  return { head, branch, tree, files, temp, copy: await copyOut(git, index, temp) }
}

/* The named files still stand on disk and in the index as they were frozen. */
async function assertSameFiles(git: Git, frozen: Frozen): Promise<void> {
  const index = join(frozen.temp, 'index-after')
  const moved = await changedBetween(git, frozen.tree, await treeOf(git, frozen.head, frozen.files, index))
  if (moved.length > 0) throw new Refusal(`refused: changed since the freeze: ${moved.join(', ')}`)
  await refuseOtherStaged(git, frozen.files, index)
}

/* Other commits came in on the same branch. A switched branch is not that. */
export async function headMoved(git: Git, frozen: Frozen): Promise<boolean> {
  return (await currentBranch(git)) === frozen.branch && (await git.run(['rev-parse', 'HEAD'])) !== frozen.head
}

async function movedText(git: Git, frozen: Frozen): Promise<string> {
  const head = await git.run(['rev-parse', 'HEAD'])
  const branch = await currentBranch(git)
  return `HEAD moved while verifying (${frozen.head.slice(0, 7)} to ${head.slice(0, 7)} on ${branch.replace('refs/heads/', '')})`
}

export interface Refrozen {
  frozen: Frozen
  /* What the commits that came in changed. */
  theirs: string[]
}

/* The same files frozen again over a HEAD that has moved on: only forward on the same branch, and only past commits that left every one of them alone. */
export async function refreeze(git: Git, frozen: Frozen): Promise<Refrozen> {
  await refuseHalfDone(git)
  const branch = await currentBranch(git)
  const head = await git.run(['rev-parse', 'HEAD'])
  const moved = await movedText(git, frozen)
  if (branch !== frozen.branch || !(await isAncestor(git, frozen.head, head))) throw new Refusal(`refused: ${moved}`)
  const theirs = await changedBetween(git, frozen.head, head)
  const shared = theirs.filter((f) => frozen.files.includes(f))
  if (shared.length > 0) throw new Refusal(`refused: ${moved} and the new commits changed ${shared.join(', ')}`)
  await assertSameFiles(git, frozen)
  const index = join(frozen.temp, 'index')
  const tree = await treeOf(git, head, frozen.files, index)
  const unnamed = (await changedBetween(git, head, tree)).filter((f) => !frozen.files.includes(f))
  if (unnamed.length > 0) throw new Refusal(`refused: ${moved} and this would now also change files that were not named: ${unnamed.join(', ')}`)
  await refuseOtherStaged(git, frozen.files, index)
  return { frozen: { ...frozen, head, tree, copy: await copyOut(git, index, frozen.temp) }, theirs }
}

/* Refuses when the repository is no longer what was frozen and verified. */
export async function assertUnmoved(git: Git, frozen: Frozen): Promise<void> {
  await refuseHalfDone(git)
  if ((await git.run(['rev-parse', 'HEAD'])) !== frozen.head || (await currentBranch(git)) !== frozen.branch) throw new Refusal(`refused: ${await movedText(git, frozen)}`)
  await assertSameFiles(git, frozen)
}
