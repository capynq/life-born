import { afterAll, describe, expect, setDefaultTimeout, test } from 'bun:test'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { typedFolder } from '../scripts/land/paths'

/* land.ts against a throwaway repository. Its verify script records what the clean copy holds, then runs the case's hook. */

const LAND = resolve(import.meta.dir, '../scripts/land.ts')
const temp = realpathSync(mkdtempSync(join(tmpdir(), 'land-test-')))
setDefaultTimeout(60_000)
afterAll(() => rmSync(temp, { recursive: true, force: true }))

const VERIFY = `
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
const read = (f) => (existsSync(f) && statSync(f).isFile() ? readFileSync(f, 'utf8') : null)
writeFileSync(process.env.SEEN, JSON.stringify({ cwd: process.cwd(), keep: read('keep.txt'), edit: read('edit.txt'), added: read('dir/new.txt'), gone: read('gone.txt'), other: read('other.txt') }))
if (process.env.HOOK) await import(process.env.HOOK)
`

/* What an outer `bun run` leaves behind would speak for the folder the command was typed in. */
const inherited = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('npm_') && name !== 'INIT_CWD'))
const env = { ...inherited, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', GIT_DIR: undefined, GIT_WORK_TREE: undefined, GIT_INDEX_FILE: undefined }
let made = 0

function write(repo: string, file: string, text: string): void {
  mkdirSync(dirname(join(repo, file)), { recursive: true })
  writeFileSync(join(repo, file), text)
}

const cleanEnv = (extra: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries({ ...env, ...extra }).filter((pair): pair is [string, string] => pair[1] !== undefined))

function spawn(cwd: string, command: string[], extra: Record<string, string> = {}): { code: number; out: string } {
  const ran = Bun.spawnSync(command, { cwd, env: cleanEnv(extra) })
  return { code: ran.exitCode, out: ran.stdout.toString() + ran.stderr.toString() }
}

function git(repo: string, ...args: string[]): string {
  const ran = spawn(repo, ['git', ...args])
  if (ran.code !== 0) throw new Error(ran.out)
  return ran.out.trimEnd()
}

/* A repository with one commit, then work of two hands in the tree: mine to land, and someone else's to leave alone. */
function setup() {
  const base = join(temp, `case-${++made}`)
  const repo = join(base, 'repo')
  write(repo, 'package.json', JSON.stringify({ scripts: { verify: 'bun verify.mjs', land: `bun ${LAND}`, wrap: 'cd dir && bun run land -- --dry -F ../../message new.txt' } }))
  write(repo, 'verify.mjs', VERIFY)
  write(repo, 'keep.txt', 'keep')
  write(repo, 'edit.txt', 'old')
  write(repo, 'gone.txt', 'gone')
  write(repo, 'other.txt', 'other at head')
  write(repo, 'staged.txt', 'staged at head')
  git(repo, 'init', '-q', '-b', 'main')
  git(repo, 'config', 'user.name', 'tester')
  git(repo, 'config', 'user.email', 'tester@example.invalid')
  git(repo, 'add', 'package.json', 'verify.mjs', 'keep.txt', 'edit.txt', 'gone.txt', 'other.txt', 'staged.txt')
  git(repo, 'commit', '-qm', 'start')
  write(repo, 'edit.txt', 'new')
  write(repo, 'dir/new.txt', 'added')
  rmSync(join(repo, 'gone.txt'))
  write(repo, 'other.txt', 'other, not mine')
  write(repo, 'staged.txt', 'staged, not mine')
  git(repo, 'add', 'staged.txt')
  write(repo, 'loose.txt', 'loose, not mine')
  const message = join(base, 'message')
  writeFileSync(message, 'land: my three files\n\nwith a body\n')
  const seen = join(base, 'seen.json')
  const hook = (body: string): string => {
    const file = join(base, 'hook.mjs')
    writeFileSync(file, `import { execFileSync } from 'node:child_process'\nimport { writeFileSync } from 'node:fs'\nconst repo = ${JSON.stringify(repo)}\n${body}\n`)
    return file
  }
  const land = (args: string[], file?: string): { code: number; out: string } => spawn(repo, [process.execPath, LAND, ...args], { SEEN: seen, ...(file ? { HOOK: file } : {}) })
  const npmRun = (folder: string, script: string[], extra: Record<string, string> = {}): { code: number; out: string } => spawn(join(repo, folder), [process.execPath, 'run', ...script], { SEEN: seen, ...extra })
  /* land leads a process group of its own, so a hook may signal all of it as a terminal would. */
  const grouped = async (args: string[], file: string): Promise<{ code: number; out: string }> => {
    const child = Bun.spawn([process.execPath, LAND, ...args], { cwd: repo, env: cleanEnv({ SEEN: seen, HOOK: file }), stdout: 'pipe', stderr: 'pipe', detached: true })
    const [code, out, err] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()])
    return { code, out: out + err }
  }
  /* Runs in git's own process, once the branch has moved and before the index is refreshed. */
  const whenRefMoved = (body: string): void => {
    const file = join(repo, '.git/hooks/reference-transaction')
    write(repo, '.git/hooks/reference-transaction', `#!/bin/sh\n[ "$1" = committed ] || exit 0\n${body}\n`)
    chmodSync(file, 0o755)
  }
  return { repo, message, seen, hook, land, npmRun, grouped, whenRefMoved }
}

const MINE = ['edit.txt', 'dir/new.txt', 'gone.txt']
const copyOf = (seen: string): string => (JSON.parse(readFileSync(seen, 'utf8')) as { cwd: string }).cwd
const othersUntouched = (repo: string): void => {
  expect(readFileSync(join(repo, 'other.txt'), 'utf8')).toBe('other, not mine')
  expect(readFileSync(join(repo, 'loose.txt'), 'utf8')).toBe('loose, not mine')
  expect(git(repo, 'diff', '--cached', '--name-only')).toBe('staged.txt')
}

describe('bun run land', () => {
  test('commits exactly the named files, verified in a clean copy that is then removed', () => {
    const { repo, message, seen, land } = setup()
    const ran = land(['-F', message, ...MINE])
    expect(ran.out).toContain('landed')
    expect(ran.code).toBe(0)
    expect(git(repo, 'show', '--name-status', '--no-renames', '--format=', 'HEAD').split('\n').sort()).toEqual(['A\tdir/new.txt', 'D\tgone.txt', 'M\tedit.txt'])
    expect(git(repo, 'log', '-1', '--format=%B')).toBe('land: my three files\n\nwith a body')
    expect(git(repo, 'rev-list', '--count', 'HEAD')).toBe('2')
    const saw = JSON.parse(readFileSync(seen, 'utf8')) as Record<string, string | null>
    expect(saw).toMatchObject({ keep: 'keep', edit: 'new', added: 'added', gone: null, other: 'other at head' })
    expect(saw.cwd?.startsWith(repo)).toBe(false)
    expect(existsSync(dirname(copyOf(seen)))).toBe(false)
    othersUntouched(repo)
    expect(git(repo, 'status', '--porcelain').split('\n').sort()).toEqual([' M other.txt', '?? loose.txt', 'M  staged.txt'])
  })

  test('--dry verifies and commits nothing', () => {
    const { repo, message, seen, land } = setup()
    const ran = land(['--dry', '-F', message, ...MINE])
    expect(ran.out).toContain('dry run')
    expect(ran.code).toBe(0)
    expect(git(repo, 'rev-list', '--count', 'HEAD')).toBe('1')
    expect(existsSync(dirname(copyOf(seen)))).toBe(false)
    othersUntouched(repo)
  })

  test('refuses before it freezes: no files, the whole tree, a folder, an unchanged file, no message', () => {
    const { repo, message, seen, land } = setup()
    for (const args of [['-F', message], ['-F', message, '.'], ['-F', message, './'], ['-F', message, ':/'], ['-F', message, '../repo'], ['-F', message, 'dir'], ['-F', message, 'keep.txt', 'edit.txt'], ['edit.txt'], ['-F', join(repo, 'nothing'), 'edit.txt']]) {
      expect(land(args).code).toBe(1)
    }
    expect(existsSync(seen)).toBe(false)
    expect(git(repo, 'rev-list', '--count', 'HEAD')).toBe('1')
    othersUntouched(repo)
  })

  test('a failed verify lands nothing', () => {
    const { repo, message, seen, hook, land } = setup()
    const ran = land(['-F', message, ...MINE], hook('process.exit(1)'))
    expect(ran.out).toContain('verify failed')
    expect(ran.code).toBe(1)
    expect(git(repo, 'rev-list', '--count', 'HEAD')).toBe('1')
    expect(existsSync(dirname(copyOf(seen)))).toBe(false)
    othersUntouched(repo)
  })

  test('refuses when HEAD moved while verifying', () => {
    const { repo, message, hook, land } = setup()
    const ran = land(['-F', message, ...MINE], hook("execFileSync('git', ['-C', repo, 'commit', '-qm', 'theirs'])"))
    expect(ran.out).toContain('HEAD moved')
    expect(ran.code).toBe(1)
    expect(git(repo, 'log', '-1', '--format=%s')).toBe('theirs')
  })

  test('refuses when a named file changed while verifying, and says which', () => {
    const { repo, message, hook, land } = setup()
    const ran = land(['-F', message, ...MINE], hook("writeFileSync(repo + '/dir/new.txt', 'changed again')\nwriteFileSync(repo + '/gone.txt', 'back')"))
    expect(ran.out).toContain('changed since the freeze: dir/new.txt, gone.txt')
    expect(ran.code).toBe(1)
    expect(git(repo, 'rev-list', '--count', 'HEAD')).toBe('1')
    othersUntouched(repo)
  })

  test('through `bun run` from a folder, paths and the message are read from that folder', () => {
    const { repo, npmRun } = setup()
    write(repo, 'new.txt', 'same name at the root, not mine')
    const ran = npmRun('dir', ['land', '--', '-F', '../../message', 'new.txt', '../edit.txt'])
    expect(ran.out).toContain('  dir/new.txt\n  edit.txt\n')
    expect(ran.code).toBe(0)
    expect(git(repo, 'show', '--name-only', '--format=', 'HEAD').split('\n').sort()).toEqual(['dir/new.txt', 'edit.txt'])
    expect(git(repo, 'status', '--porcelain', '--', 'new.txt')).toBe('?? new.txt')
  })

  test('in a nested `bun run` the folder is the inner one, whatever the variables inherited say', () => {
    const { repo, npmRun } = setup()
    write(repo, 'new.txt', 'same name at the root, not mine')
    for (const ran of [npmRun('.', ['wrap']), npmRun('dir', ['land', '--', '--dry', '-F', '../../message', 'new.txt'], { npm_config_local_prefix: repo, INIT_CWD: repo })]) {
      expect(ran.out).toContain(':\n  dir/new.txt\nfrozen: 1 files')
      expect(ran.code).toBe(0)
    }
  })

  test('the typed folder is asked of the runner, or is unknown', () => {
    const root = join(temp, 'typed')
    const sub = join(root, 'sub')
    mkdirSync(sub, { recursive: true })
    const by = (env: Record<string, string>, runner: string | null): string | null => typedFolder(root, { npm_lifecycle_script: 'bun scripts/land.ts', ...env }, root, () => runner)
    expect(typedFolder(sub, {}, root)).toBe(sub)
    expect(by({ npm_config_user_agent: 'bun/1.3.5', npm_config_local_prefix: root }, sub)).toBe(sub)
    expect(by({ npm_config_user_agent: 'npm/10', INIT_CWD: sub }, null)).toBe(sub)
    expect(by({ npm_config_user_agent: 'bun/1.3.5', npm_config_local_prefix: sub, INIT_CWD: sub }, null)).toBeNull()
    expect(by({ npm_config_user_agent: 'bun/1.3.5' }, temp)).toBeNull()
  })

  test('with no typed folder to go by, only absolute paths are taken', () => {
    const { repo, message } = setup()
    const unknown = { SEEN: join(repo, '../seen.json'), npm_lifecycle_script: 'bun scripts/land.ts', npm_config_user_agent: 'npm/10' }
    const relative = spawn(repo, [process.execPath, LAND, '--dry', '-F', message, 'edit.txt'], unknown)
    expect(relative.out).toContain('give its absolute path')
    expect(relative.code).toBe(1)
    expect(spawn(repo, [process.execPath, LAND, '--dry', '-F', message, join(repo, 'edit.txt')], unknown).code).toBe(0)
  })

  test('refuses staged content that is neither HEAD nor the working file, and takes what is staged as it is on disk', () => {
    const { repo, message, land } = setup()
    write(repo, 'edit.txt', 'staged only')
    git(repo, 'add', 'edit.txt')
    write(repo, 'edit.txt', 'new')
    const half = land(['-F', message, ...MINE])
    expect(half.out).toContain('neither HEAD nor the working file in edit.txt')
    expect(half.code).toBe(1)
    git(repo, 'rm', '-qf', '--cached', 'edit.txt')
    expect(land(['-F', message, ...MINE]).out).toContain('neither HEAD nor the working file in edit.txt')
    expect(git(repo, 'rev-list', '--count', 'HEAD')).toBe('1')
    git(repo, 'add', 'edit.txt', 'dir/new.txt')
    expect(land(['-F', message, ...MINE]).code).toBe(0)
  })

  test('a file replaced by a folder lands only with every path it changes named', () => {
    const { repo, message, land } = setup()
    rmSync(join(repo, 'keep.txt'))
    write(repo, 'keep.txt/inner', 'inside')
    for (const [name, unnamed] of [['keep.txt/inner', 'keep.txt'], ['keep.txt', 'keep.txt/inner']]) {
      const ran = land(['-F', message, name])
      expect(ran.out).toContain(`files that were not named: ${unnamed}`)
      expect(ran.code).toBe(1)
    }
    expect(git(repo, 'rev-list', '--count', 'HEAD')).toBe('1')
    const both = land(['-F', message, 'keep.txt', 'keep.txt/inner'])
    expect(both.code).toBe(0)
    expect(git(repo, 'show', '--name-status', '--no-renames', '--format=', 'HEAD').split('\n').sort()).toEqual(['A\tkeep.txt/inner', 'D\tkeep.txt'])
    expect(git(repo, 'status', '--porcelain', '--', 'keep.txt')).toBe('')
  })

  test('a folder replaced by a file lands the same way', () => {
    const { repo, message, land } = setup()
    write(repo, 'pair/one', 'one')
    git(repo, 'add', 'pair/one')
    git(repo, 'commit', '-qm', 'a folder', '--', 'pair/one')
    rmSync(join(repo, 'pair'), { recursive: true })
    write(repo, 'pair', 'now a file')
    expect(land(['-F', message, 'pair']).out).toContain('files that were not named: pair/one')
    const both = land(['-F', message, 'pair', 'pair/one'])
    expect(both.code).toBe(0)
    expect(git(repo, 'show', '--name-status', '--no-renames', '--format=', 'HEAD').split('\n').sort()).toEqual(['A\tpair', 'D\tpair/one'])
    expect(git(repo, 'status', '--porcelain', '--', 'pair')).toBe('')
  })

  test('a locked index stops it before the branch moves', () => {
    const { repo, message, hook, land } = setup()
    const ran = land(['-F', message, ...MINE], hook("writeFileSync(repo + '/.git/index.lock', '')"))
    expect(ran.out).toContain('Nothing was committed')
    expect(ran.code).toBe(1)
    expect(git(repo, 'rev-list', '--count', 'HEAD')).toBe('1')
  })

  /* A git in front of the real one, for what has to happen at one exact step. */
  const shim = (base: string, body: string): Record<string, string> => {
    write(base, 'bin/git', `#!/bin/sh\n${body}\nexec '${Bun.which('git')}' "$@"\n`)
    chmodSync(join(base, 'bin/git'), 0o755)
    return { PATH: `${join(base, 'bin')}:${process.env.PATH}` }
  }

  test('what git says on stderr is not taken for its answer', () => {
    const { repo, message, seen } = setup()
    const env = shim(join(repo, '..'), 'echo "warning: noise" >&2')
    const ran = spawn(repo, [process.execPath, LAND, '-F', message, ...MINE], { SEEN: seen, ...env })
    expect(ran.out).toContain('(not pushed)')
    expect(ran.code).toBe(0)
  })

  test('a branch switched or a file staged during the wait for the lock stops the landing', () => {
    /* At commit-tree an index lock appears; half a second later the change is made and the lock goes. */
    const staged = `GIT_INDEX_FILE=.git/index.lock '${Bun.which('git')}' update-index --cacheinfo 100644,$(echo theirs | '${Bun.which('git')}' hash-object -w --stdin),edit.txt`
    for (const [prepare, change] of [
      [`cp .git/index .git/index.lock; ${staged}`, 'mv .git/index.lock .git/index'],
      [': > .git/index.lock', `'${Bun.which('git')}' symbolic-ref HEAD refs/heads/other; rm .git/index.lock`],
    ]) {
      const { repo, message, seen } = setup()
      git(repo, 'branch', 'other')
      const env = shim(join(repo, '..'), `case " $* " in *" commit-tree "*) ${prepare}; (sleep 0.5; ${change}) >/dev/null 2>&1 & ;; esac`)
      const ran = spawn(repo, [process.execPath, LAND, '-F', message, ...MINE], { SEEN: seen, ...env })
      expect(ran.out).toContain('changed while waiting')
      expect(ran.code).toBe(1)
      expect(git(repo, 'rev-list', '--count', 'main')).toBe('1')
    }
  })

  test('an index that cannot be refreshed after the commit is reported with the command that repairs it', () => {
    const { repo, message, land, whenRefMoved } = setup()
    whenRefMoved(`: > '${repo}/.git/index.lock'`)
    const ran = land(['-F', message, ...MINE])
    expect(ran.out).toContain('\nLANDED, but the index needs repair\nCommitted ')
    expect(ran.code).toBe(3)
    expect(git(repo, 'rev-list', '--count', 'HEAD')).toBe('2')
    const repair = ran.out.split('\n').find((line) => line.startsWith('  git -C ')) ?? ''
    expect(repair).toEndWith("reset -q HEAD -- 'dir/new.txt' 'edit.txt' 'gone.txt'")
    rmSync(join(repo, '.git/index.lock'))
    expect(spawn(temp, ['sh', '-c', repair]).code).toBe(0)
    expect(git(repo, 'status', '--porcelain', '--', ...MINE)).toBe('')
    othersUntouched(repo)
  })

  test('Ctrl-C between the commit and the index refresh waits for the refresh', async () => {
    const { repo, message, hook, grouped, whenRefMoved } = setup()
    /* The hook's parent is git, and git's is land, which leads its group. */
    whenRefMoved(`kill -s INT -- "-$(ps -o ppid= -p $PPID | tr -d ' ')"; sleep 1`)
    const ran = await grouped(['-F', message, ...MINE], hook(''))
    expect(ran.out).toContain('the commit was finished first')
    expect(ran.out).toContain('landed')
    expect(ran.code).toBe(0)
    expect(git(repo, 'status', '--porcelain', '--', ...MINE)).toBe('')
  })
})
