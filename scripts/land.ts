import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { listGrowth, withTightList } from './checks/rules'
import { LIST_FILE } from './checks/rules/limits.constants'
import { EXIT } from './guard/guard.constants'
import { nested } from './guard/run'
import { commit, type Landed } from './land/commit'
import { assertUnmoved, COPY_ENV, freeze, headMoved, makeTemp, refreeze, removeTemp, type Frozen } from './land/freeze'
import { gitAt, Refusal, type Git } from './land/git'
import { cover, owe, owed } from './land/owed'
import { fromTyped, namedFiles, typedFolder } from './land/paths'
import { onExit, run } from './lib/run'

/* bun run land -- [--quick] [--dry] [--accept-new] -F <message file> <file>...
   Freezes exactly those files over HEAD in a clean copy, runs `bun run verify` there, and only when all is green commits exactly that tree on the current branch. It never pushes.
   --quick runs `verify --quick` and lists the commit as owing a full run (`bun run verify -- --head`). --dry stops before the commit.
   A list of code-rule breaks that allows more than HEAD's is refused without --accept-new.
   When HEAD moved meanwhile past commits that share no file, the files are frozen again over it and the tests both can move are run.
   Exit 1: nothing was committed. Exit 3: committed, but the index needs the repair it prints. */

/* A guard kills, and could part the branch's move from the index's refresh. Its verify books its own place, after the files are frozen. */
const INSIDE = 'refused: land runs by itself, with no guard before it: its verify books a place of its own'
const USAGE = 'usage: bun run land -- [--quick] [--dry] [--accept-new] -F <message file> <file>...'
const MOVES = 3

interface Asked {
  quick: boolean
  dry: boolean
  acceptNew: boolean
  messageFile: string
  paths: string[]
}

function parse(args: string[]): Asked {
  const asked: Asked = { quick: false, dry: false, acceptNew: false, messageFile: '', paths: [] }
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--dry') asked.dry = true
    else if (args[i] === '--quick') asked.quick = true
    else if (args[i] === '--accept-new') asked.acceptNew = true
    else if (args[i] === '-F') asked.messageFile = args[++i] ?? ''
    else if (args[i].startsWith('-') && args[i] !== '--') throw new Refusal(`unknown option ${args[i]}\n${USAGE}`)
    else if (args[i] !== '--') asked.paths.push(args[i])
  }
  if (asked.messageFile === '') throw new Refusal(USAGE)
  return asked
}

function readMessage(file: string): string {
  let text = ''
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    throw new Refusal(`refused: cannot read the message file ${file}`)
  }
  if (text.trim() === '') throw new Refusal('refused: the message is empty')
  return text
}

async function verify(frozen: Frozen, args: string[]): Promise<void> {
  const ran = await run([process.execPath, 'run', 'verify', ...(args.length > 0 ? ['--', ...args] : [])], { cwd: frozen.copy, show: true, env: COPY_ENV })
  if (ran.code !== 0) throw new Refusal(ran.code === EXIT.refused ? 'not landed: verify got no place, see the line above' : 'not landed: verify failed')
}

function listFile(frozen: Frozen, name: string, files: string[]): string {
  const file = join(frozen.temp, name)
  writeFileSync(file, `${files.join('\n')}\n`)
  return file
}

/* What a failing code-rule step said, as a refusal of the landing. */
async function ruled<T>(step: () => Promise<T>): Promise<T> {
  try {
    return await step()
  } catch (error) {
    const said = (error as Error).message
    throw new Refusal(said.startsWith('not landed') ? said : `not landed: ${said}`)
  }
}

/* The list may grow only on purpose, so it is asked before the long run. */
async function assertNotGrown(git: Git, frozen: Frozen, acceptNew: boolean): Promise<void> {
  const grown = await ruled(() => listGrowth(git, frozen))
  if (grown.length === 0) return
  console.log(grown.join('\n'))
  if (!acceptNew) throw new Refusal('not landed: the list of code-rule breaks grows by the lines above: split it')
}

/* The list of code-rule breaks goes in as the committed files need it, named or not, so that no line of unlanded work goes with them. */
/* The tree's own list follows the one just committed, unless someone has changed it since it was frozen. */
async function followList(git: Git, frozen: Frozen): Promise<void> {
  const live = join(git.root, LIST_FILE)
  if (!existsSync(live)) return
  const same = (await git.run(['hash-object', live])) === (await git.run(['rev-parse', `${frozen.tree}:${LIST_FILE}`]))
  if (same) copyFileSync(join(frozen.copy, LIST_FILE), live)
}

/* Once the commit stands, nothing may read as a refusal of it: what fails after that is only said. */
async function afterwards(undone: string, step: () => Promise<unknown>): Promise<void> {
  try {
    await step()
  } catch (error) {
    console.log(`warning: the commit is made, but ${undone}: ${(error as Error).message}`)
  }
}

/* Commits what was verified, following HEAD when other landings came in first. Null on a dry run. */
async function settle(git: Git, first: Frozen, asked: Asked): Promise<Landed | null> {
  let frozen = first
  for (let moves = 0; ; moves++) {
    if (moves < MOVES && (await headMoved(git, frozen))) {
      const next = await refreeze(git, frozen)
      frozen = next.frozen
      console.log(`HEAD moved, and the new commits share no file: verifying what both can move over ${frozen.head.slice(0, 7)}`)
      await verify(frozen, ['--quick', '--files', listFile(frozen, 'mine', frozen.files), '--beside', listFile(frozen, 'theirs', next.theirs)])
      continue
    }
    await assertUnmoved(git, frozen)
    if (asked.dry) return null
    const unchecked = asked.quick || frozen.head !== first.head
    let done: { going: Frozen; landed: Landed }
    try {
      const going = await ruled(() => withTightList(git, frozen))
      const landed = await commit(git, going, join(frozen.temp, 'message'), async (made) => {
        if (unchecked) await afterwards('it was not listed as owing a full run', () => owe(git, made))
      })
      done = { going, landed }
    } catch (error) {
      const again = error instanceof Refusal && error.code === 1 && moves < MOVES && (await headMoved(git, frozen))
      if (!again) throw error
      continue
    }
    if (done.going !== frozen) {
      console.log(`${LIST_FILE} went in, as these files need it`)
      await afterwards("the tree's own list does not follow it", () => followList(git, frozen))
    }
    return done.landed
  }
}

async function land(cwd: string): Promise<void> {
  if (nested() && process.env.NODE_ENV !== 'test') throw new Refusal(INSIDE)
  const asked = parse(process.argv.slice(2))
  const top = await run(['git', 'rev-parse', '--show-toplevel'], { cwd })
  if (top.code !== 0) throw new Refusal('refused: not in a git repository')
  const git = gitAt(top.stdout.trim())
  const folder = typedFolder(cwd, process.env, git.root)
  const message = readMessage(fromTyped(folder, asked.messageFile))
  const files = await namedFiles(git, folder, asked.paths)
  console.log(`landing from ${git.root}:\n${files.map((f) => `  ${f}`).join('\n')}`)
  const temp = makeTemp(git.root)
  onExit(() => removeTemp(temp))
  try {
    const frozen = await freeze(git, files, temp)
    await assertNotGrown(git, frozen, asked.acceptNew)
    const branch = frozen.branch.replace('refs/heads/', '')
    writeFileSync(join(temp, 'message'), message)
    console.log(`frozen: ${files.length} files over ${frozen.head.slice(0, 7)}, verifying`)
    await verify(frozen, asked.quick ? ['--quick', '--files', listFile(frozen, 'mine', files)] : [])
    const landed = await settle(git, frozen, asked)
    if (!landed) {
      console.log(`dry run: would commit on ${branch}`)
      return
    }
    if (landed.interrupted) console.log('interrupted while committing: the commit was finished first')
    for (const file of landed.left) console.log(`warning: ${file} had a staged edit, which stays staged: look at it before the next commit`)
    console.log(`landed ${landed.made.slice(0, 7)} on ${branch}: ${files.length} files (not pushed)`)
    await afterwards('the list of commits owing a full run is not settled', async () => {
      /* The full run held every commit under the HEAD it was first frozen on, and none that came in later. */
      if (!asked.quick) await cover(git, frozen.head)
      const waiting = (await owed(git)).length
      if (waiting > 0) console.log(`${waiting} commits have had no full run: bun run verify -- --head`)
    })
  } finally {
    removeTemp(temp)
  }
}

try {
  await land(process.cwd())
} catch (error) {
  if (!(error instanceof Refusal)) throw error
  console.log(error.message)
  process.exit(error.code)
}
