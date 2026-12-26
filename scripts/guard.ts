import { resolve } from 'node:path'
import { parseArgs } from './guard/args'
import { EXIT, USAGE } from './guard/guard.constants'
import { asTyped } from './guard/run'
import { typedFolder } from './land/paths'

/* bun run guard -- [--gb 4] [--time 600] [--wait 0] <command...>
   Runs a heavy command inside one budget of the machine, and kills it over its memory or time, or when memory or disk run short.
   Exit: the command's own; 75 not started, 137 memory, 124 time, 74 disk or system pressure. */

/* `bun run` starts the script at the package root: the command runs in the folder it was typed in. */
function typed(): string {
  const root = resolve(import.meta.dir, '..')
  const lifecycle = process.env.npm_lifecycle_script ?? ''
  if (process.cwd() !== root || !lifecycle.includes('guard.ts')) return process.cwd()
  /* typedFolder asks only for a landing, so it is asked as for one. */
  return typedFolder(root, { ...process.env, npm_lifecycle_script: 'land.ts' }, root) ?? root
}

const asked = parseArgs(process.argv.slice(2))
if (!asked) {
  console.log(USAGE)
  process.exit(EXIT.usage)
}
process.exit(await asTyped({ ...asked, folder: typed() }))
