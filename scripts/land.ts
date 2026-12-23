import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { commit } from './land/commit'
import { assertUnmoved, freeze, makeTemp, removeTemp } from './land/freeze'
import { gitAt, Refusal } from './land/git'
import { fromTyped, namedFiles, typedFolder } from './land/paths'
import { onExit, run } from './lib/run'

/* bun run land -- [--dry] -F <message file> <file>...
   Freezes exactly those files over HEAD in a clean copy, runs `bun run verify` there, and only when all is green commits exactly that tree on the current branch. --dry stops before the commit. It never pushes.
   Exit 1: nothing was committed. Exit 3: committed, but the index needs the repair it prints. */

const USAGE = 'usage: bun run land -- [--dry] -F <message file> <file>...'
/* What the verify of the copy must not inherit from this run. */
const OWN_ENV = { GIT_DIR: undefined, GIT_WORK_TREE: undefined, GIT_INDEX_FILE: undefined, INIT_CWD: undefined, npm_config_local_prefix: undefined }

function parse(args: string[]): { dry: boolean; messageFile: string; paths: string[] } {
  let dry = false
  let messageFile = ''
  const paths: string[] = []
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--dry') dry = true
    else if (args[i] === '-F') messageFile = args[++i] ?? ''
    else if (args[i].startsWith('-') && args[i] !== '--') throw new Refusal(`unknown option ${args[i]}\n${USAGE}`)
    else if (args[i] !== '--') paths.push(args[i])
  }
  if (messageFile === '') throw new Refusal(USAGE)
  return { dry, messageFile, paths }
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

async function land(cwd: string): Promise<void> {
  const { dry, messageFile, paths } = parse(process.argv.slice(2))
  const top = await run(['git', 'rev-parse', '--show-toplevel'], { cwd })
  if (top.code !== 0) throw new Refusal('refused: not in a git repository')
  const git = gitAt(top.stdout.trim())
  const folder = typedFolder(cwd, process.env, git.root)
  const message = readMessage(fromTyped(folder, messageFile))
  const files = await namedFiles(git, folder, paths)
  console.log(`landing from ${git.root}:\n${files.map((f) => `  ${f}`).join('\n')}`)
  const temp = makeTemp(git.root)
  onExit(() => removeTemp(temp))
  try {
    const frozen = await freeze(git, files, temp)
    const branch = frozen.branch.replace('refs/heads/', '')
    writeFileSync(join(temp, 'message'), message)
    console.log(`frozen: ${files.length} files over ${frozen.head.slice(0, 7)}, verifying`)
    const verified = await run([process.execPath, 'run', 'verify'], { cwd: frozen.copy, show: true, env: OWN_ENV })
    if (verified.code !== 0) throw new Refusal('not landed: verify failed')
    await assertUnmoved(git, frozen)
    if (dry) {
      console.log(`dry run: would commit on ${branch}`)
      return
    }
    const { made, interrupted } = await commit(git, frozen, join(temp, 'message'))
    if (interrupted) console.log('interrupted while committing: the commit was finished first')
    console.log(`landed ${made.slice(0, 7)} on ${branch}: ${files.length} files (not pushed)`)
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
