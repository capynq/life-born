import { lstatSync, readlinkSync, realpathSync, type Stats } from 'node:fs'
import { basename, isAbsolute, relative, resolve, sep } from 'node:path'
import { Refusal, type Git } from './git'

/* The paths a landing may name: single files, spelled out, read from the folder the command was typed in. */

const ABOVE = 5

function processFolder(pid: number): string | null {
  if (process.platform === 'linux') {
    try {
      return readlinkSync(`/proc/${pid}/cwd`)
    } catch {
      return null
    }
  }
  const listed = Bun.spawnSync([Bun.which('lsof') ?? '/usr/sbin/lsof', '-a', '-p', String(pid), '-d', 'cwd', '-Fn']).stdout.toString()
  return listed.split('\n').find((line) => line.startsWith('n'))?.slice(1) ?? null
}

/* The folder `bun run` itself stands in: it moves only the script to the package root. It is the nearest bun above this process, past any shell. */
function runnerFolder(): string | null {
  let pid = process.ppid
  for (let i = 0; i < ABOVE && pid > 1; i++) {
    const row = Bun.spawnSync(['ps', '-o', 'ppid=,comm=', '-p', String(pid)]).stdout.toString().trim()
    const gap = row.indexOf(' ')
    if (basename(row.slice(gap + 1).trim()) === 'bun') return processFolder(pid)
    pid = Number(row.slice(0, gap))
  }
  return null
}

/* Under `bun run` the script starts at the package root. The variables that name the typed folder are inherited by a nested run, so bun's own folder is asked instead; npm sets INIT_CWD. Null when it cannot be known. */
export function typedFolder(cwd: string, env: Record<string, string | undefined>, root: string, runner: () => string | null = runnerFolder): string | null {
  if (!(env.npm_lifecycle_script ?? '').includes('land.ts')) return cwd
  const said = (env.npm_config_user_agent ?? '').startsWith('bun/') ? runner() : env.INIT_CWD
  if (!said) return null
  try {
    const folder = realpathSync(said)
    return folder === root || folder.startsWith(root + sep) ? folder : null
  } catch {
    return null
  }
}

export function fromTyped(folder: string | null, path: string): string {
  if (isAbsolute(path)) return resolve(path)
  if (folder === null) throw new Refusal(`refused: cannot tell which folder ${path} was typed in, give its absolute path`)
  return resolve(folder, path)
}

function onDisk(path: string): Stats | null {
  try {
    return lstatSync(path)
  } catch {
    return null
  }
}

export async function namedFiles(git: Git, folder: string | null, given: string[]): Promise<string[]> {
  if (given.length === 0) throw new Refusal('name the files to land')
  const files = new Set<string>()
  for (const path of given) {
    const full = fromTyped(folder, path)
    const inside = relative(git.root, full)
    if (path === '.' || path.startsWith(':') || inside === '' || inside === '..' || inside.startsWith(`..${sep}`) || isAbsolute(inside)) {
      throw new Refusal(`refused: ${path} is not one file of this repository`)
    }
    const file = inside.split(sep).join('/')
    const listed = await git.run(['ls-tree', 'HEAD', '--', file])
    const tree = listed.split('\t')[0].includes(' tree ')
    const stat = onDisk(full)
    /* A file that became a folder, or a folder that became a file, is one file on one side and may be named. */
    const folderNow = stat?.isDirectory() === true && (listed === '' || tree)
    if (folderNow || (tree && (stat === null || stat.isDirectory()))) throw new Refusal(`refused: ${path} is a directory, name its files`)
    files.add(file)
  }
  return [...files].sort()
}
