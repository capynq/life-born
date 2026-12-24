import { afterAll, describe, expect, setDefaultTimeout, test } from 'bun:test'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { typedFolder } from '../scripts/land/paths'

/* land.ts against a throwaway repository. Its verify script records what the clean copy holds and how it was asked, then runs the case's hook. */

const LAND = resolve(import.meta.dir, '../scripts/land.ts')
const temp = realpathSync(mkdtempSync(join(tmpdir(), 'land-test-')))
setDefaultTimeout(60_000)
afterAll(() => rmSync(temp, { recursive: true, force: true }))

const VERIFY = `
import { appendFileSync, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
const read = (f) => (existsSync(f) && statSync(f).isFile() ? readFileSync(f, 'utf8') : null)
writeFileSync(process.env.SEEN, JSON.stringify({ cwd: process.cwd(), keep: read('keep.txt'), edit: read('edit.txt'), added: read('dir/new.txt'), gone: read('gone.txt'), other: read('other.txt') }))
const args = process.argv.slice(2)
const listed = (option) => (args.includes(option) ? read(args[args.indexOf(option) + 1]).trim().split('\\n') : null)
appendFileSync(process.env.SEEN + '.runs', JSON.stringify({ options: args.filter((a) => a.startsWith('--')), mine: listed('--files'), theirs: listed('--beside'), other: read('other.txt') }) + '\\n')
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
  const runs = (): { options: string[]; mine: string[] | null; theirs: string[] | null; other: string }[] => readFileSync(`${seen}.runs`, 'utf8').trim().split('\n').map((line) => JSON.parse(line))
  const owed = (): string[] => (existsSync(join(repo, '.git/unverified')) ? readdirSync(join(repo, '.git/unverified')) : [])
  return { repo, message, seen, hook, land, npmRun, grouped, whenRefMoved, runs, owed }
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

  /* Another landing while verifying: the staged file of the other hand, once. */
  const THEIRS = "if (execFileSync('git', ['-C', repo, 'rev-list', '--count', 'HEAD']).toString().trim() === '1') execFileSync('git', ['-C', repo, 'commit', '-qm', 'theirs'])"

  test('--quick asks for the quick verify of exactly the named files and lists the commit as owing a full run, which a full landing settles', () => {
    const { repo, message, land, runs, owed } = setup()
    const quick = land(['--quick', '-F', message, ...MINE])
    expect(quick.code).toBe(0)
    expect(runs()).toEqual([{ options: ['--quick', '--files'], mine: ['dir/new.txt', 'edit.txt', 'gone.txt'], theirs: null, other: 'other at head' }])
    expect(owed()).toEqual([git(repo, 'rev-parse', 'HEAD')])
    expect(quick.out).toContain('1 commits have had no full run: bun run verify -- --head')
    write(repo, 'edit.txt', 'newer')
    const full = land(['-F', message, 'edit.txt'])
    expect(full.code).toBe(0)
    expect(runs().at(-1)?.options).toEqual([])
    expect(owed()).toEqual([])
    expect(full.out).not.toContain('no full run')
  })

  test('HEAD moved past commits that share no file: frozen again over them, what both can move verified, then committed', () => {
    const { repo, message, hook, land, runs, owed } = setup()
    const ran = land(['-F', message, ...MINE], hook(THEIRS))
    expect(ran.out).toContain('HEAD moved, and the new commits share no file')
    expect(ran.code).toBe(0)
    expect(git(repo, 'log', '--format=%s').split('\n')).toEqual(['land: my three files', 'theirs', 'start'])
    expect(git(repo, 'show', '--name-status', '--no-renames', '--format=', 'HEAD').split('\n').sort()).toEqual(['A\tdir/new.txt', 'D\tgone.txt', 'M\tedit.txt'])
    expect(runs().map((r) => [r.options, r.mine, r.theirs])).toEqual([
      [[], null, null],
      [['--quick', '--files', '--beside'], ['dir/new.txt', 'edit.txt', 'gone.txt'], ['staged.txt']],
    ])
    expect(owed()).toEqual([git(repo, 'rev-parse', 'HEAD')])
    expect(git(repo, 'status', '--porcelain').split('\n').sort()).toEqual([' M other.txt', '?? loose.txt'])
  })

  test('the code-rule list goes in as the committed files need it, and the tree follows unless its list was changed', () => {
    const { repo, message, land } = setup()
    const list = 'scripts/checks/rules.list.txt'
    write(repo, list, 'any src/gone.ts - 900 abc\n')
    git(repo, 'add', list)
    git(repo, 'commit', '-qm', 'a list', '--only', list)
    const dry = land(['--dry', '-F', message, 'edit.txt'])
    expect(dry.code).toBe(0)
    expect(readFileSync(join(repo, list), 'utf8')).toBe('any src/gone.ts - 900 abc\n')
    const unnamed = land(['-F', message, 'edit.txt'])
    expect(unnamed.out).toContain(`${list} went in`)
    expect(git(repo, 'show', '--name-only', '--format=', 'HEAD').split('\n').sort()).toEqual(['edit.txt', list])
    expect(git(repo, 'show', `HEAD:${list}`)).not.toContain('src/')
    expect(git(repo, 'status', '--porcelain', '--', list)).toBe('')

    git(repo, 'commit', '-qm', 'stale again', '--only', 'keep.txt', '--allow-empty')
    write(repo, list, 'any src/gone.ts - 900 abc\n')
    git(repo, 'commit', '-qm', 'a list again', '--only', list)
    write(repo, list, 'any src/theirs.ts - 900 abc\n')
    write(repo, 'edit.txt', 'newer')
    expect(land(['-F', message, 'edit.txt']).code).toBe(0)
    expect(git(repo, 'show', `HEAD:${list}`)).not.toContain('src/')
    expect(readFileSync(join(repo, list), 'utf8')).toBe('any src/theirs.ts - 900 abc\n')
  })

  test('a staged edit of the code-rule list is not dropped by a landing that rewrites it', () => {
    const { repo, message, land } = setup()
    const list = 'scripts/checks/rules.list.txt'
    write(repo, list, 'any src/gone.ts - 900 abc\n')
    git(repo, 'add', list)
    git(repo, 'commit', '-qm', 'a list', '--only', list)
    write(repo, list, 'any src/theirs.ts - 900 abc\n')
    git(repo, 'add', list)
    const ran = land(['-F', message, 'edit.txt'])
    expect(ran.code).toBe(0)
    expect(ran.out).toContain(`warning: ${list} had a staged edit, which stays staged`)
    expect(git(repo, 'show', `:${list}`)).toBe('any src/theirs.ts - 900 abc')
    expect(git(repo, 'show', `HEAD:${list}`)).not.toContain('src/')
    expect(git(repo, 'status', '--porcelain', '--', 'edit.txt')).toBe('')
  })

  test('a list of code-rule breaks that grows is refused before the long run, unless it is meant', () => {
    const { repo, message, land } = setup()
    const list = 'scripts/checks/rules.list.txt'
    write(repo, list, '# empty\n')
    git(repo, 'add', list)
    git(repo, 'commit', '-qm', 'a list', '--only', list)
    write(repo, 'src/loose.ts', 'export const loose: any = 1\n')
    write(repo, list, 'any src/loose.ts - 1 abc\n')
    const refused = land(['-F', message, 'src/loose.ts', list])
    expect(refused.code).toBe(1)
    expect(refused.out).toContain('src/loose.ts')
    expect(refused.out).toContain('not landed: the list of code-rule breaks grows by the lines above: split it')
    expect(refused.out).not.toContain('frozen:')
    expect(git(repo, 'log', '-1', '--format=%s')).toBe('a list')
    const meant = land(['--accept-new', '-F', message, 'src/loose.ts', list])
    expect(meant.out).toContain('landed ')
    expect(meant.code).toBe(0)
    expect(git(repo, 'show', `HEAD:${list}`)).toContain('any src/loose.ts - 1 ')
  })

  test('what fails once the commit is made is a warning, never a refusal', () => {
    const { repo, message, hook, land } = setup()
    const list = 'scripts/checks/rules.list.txt'
    write(repo, list, 'any src/gone.ts - 900 abc\n')
    git(repo, 'add', list)
    git(repo, 'commit', '-qm', 'a list', '--only', list)
    writeFileSync(join(repo, '.git/unverified'), 'in the way')
    /* git cannot hash a folder, so the look at the tree's own list fails after the commit. */
    const inTheWay = `const { rmSync, mkdirSync } = await import('node:fs')\nrmSync(repo + '/${list}')\nmkdirSync(repo + '/${list}')`
    const ran = land(['--quick', '-F', message, 'edit.txt'], hook(inTheWay))
    expect(ran.out).toContain("warning: the commit is made, but the tree's own list does not follow it")
    expect(ran.out).toContain('warning: the commit is made, but it was not listed as owing a full run')
    expect(ran.out).toContain('warning: the commit is made, but the list of commits owing a full run is not settled')
    expect(ran.out).not.toContain('refused')
    expect(ran.out).not.toContain('not landed')
    expect(ran.out).toContain('landed ')
    expect(ran.code).toBe(0)
    expect(git(repo, 'log', '--format=%s').split('\n')).toEqual(['land: my three files', 'a list', 'start'])
  })

  test('a full landing that followed HEAD does not settle the quick commit that came in during its run', () => {
    const { repo, message, hook, land, owed } = setup()
    const listed = `${THEIRS}\nconst { mkdirSync } = await import('node:fs')\nmkdirSync(repo + '/.git/unverified', { recursive: true })\nif (!process.argv.includes('--beside')) writeFileSync(repo + '/.git/unverified/' + execFileSync('git', ['-C', repo, 'rev-parse', 'HEAD']).toString().trim(), '')`
    const ran = land(['-F', message, ...MINE], hook(listed))
    expect(ran.code).toBe(0)
    expect(owed().sort()).toEqual([git(repo, 'rev-parse', 'HEAD'), git(repo, 'rev-parse', 'HEAD~1')].sort())
  })

  test('HEAD moving again during the second look is followed too', () => {
    const { repo, message, hook, land, runs } = setup()
    const each = "const n = execFileSync('git', ['-C', repo, 'rev-list', '--count', 'HEAD']).toString().trim()\nif (n !== '3') execFileSync('git', ['-C', repo, '-c', 'core.hooksPath=/dev/null', 'commit', '--allow-empty', '--only', '-qm', 'theirs ' + n])"
    const ran = land(['-F', message, ...MINE], hook(each))
    expect(ran.code).toBe(0)
    expect(runs().length).toBe(3)
    expect(git(repo, 'log', '--format=%s').split('\n')).toEqual(['land: my three files', 'theirs 2', 'theirs 1', 'start'])
  })

  test('HEAD moved past a commit that changed a named file, or moved backward, is refused', () => {
    const shared = setup()
    const ran = shared.land(['-F', shared.message, ...MINE], shared.hook("execFileSync('git', ['-C', repo, 'commit', '-qm', 'theirs', '--', 'edit.txt'])"))
    expect(ran.out).toContain('HEAD moved')
    expect(ran.out).toContain('the new commits changed edit.txt')
    expect(ran.code).toBe(1)
    expect(git(shared.repo, 'log', '-1', '--format=%s')).toBe('theirs')

    const back = setup()
    git(back.repo, 'commit', '-qm', 'second')
    const reset = back.land(['-F', back.message, ...MINE], back.hook("execFileSync('git', ['-C', repo, 'reset', '-q', '--soft', 'HEAD~1'])"))
    expect(reset.out).toContain('HEAD moved')
    expect(reset.code).toBe(1)
    expect(git(back.repo, 'rev-list', '--count', 'HEAD')).toBe('1')
  })

  test('a second look that fails lands nothing', () => {
    const { repo, message, hook, land, owed } = setup()
    const ran = land(['--quick', '-F', message, ...MINE], hook(`${THEIRS}\nif (process.argv.includes('--beside')) process.exit(1)`))
    expect(ran.out).toContain('verify failed')
    expect(ran.code).toBe(1)
    expect(git(repo, 'log', '-1', '--format=%s')).toBe('theirs')
    expect(owed()).toEqual([])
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
