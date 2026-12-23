import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, statSync, symlinkSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { seeEnded } from './procs'
import { HOST, PORT_FROM, PORT_TO, TREE_PARTS, VITE_BOOT_MS, VITE_CONFIG } from './shots.constants'

export const REPO = resolve(import.meta.dir, '../..')

export interface Server {
  url: string
  stop(): Promise<void>
}

type Undo = () => void | Promise<void>

/* Everything this run started or made, so that any way out takes it back. */
const cleanups = new Set<Undo>()

/* Set by the first cleanup: a Ctrl-C can arrive while a start is under way, and nothing may be started after it. */
let closed = false

export async function cleanUp(): Promise<void> {
  closed = true
  for (const undo of [...cleanups].reverse()) {
    if (cleanups.delete(undo)) {
      try {
        await undo()
      } catch (error) {
        console.log(`cleanup: ${(error as Error).message}`)
      }
    }
  }
}

export function onCleanUp(undo: Undo): () => Promise<void> {
  cleanups.add(undo)
  return async () => {
    if (cleanups.delete(undo)) {
      await undo()
    }
  }
}

export function scratchDir(label: string): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), `lifeborn-shots-${label}-`)))
  onCleanUp(() => {
    rmSync(dir, { recursive: true, force: true })
    console.log(`  removed ${dir}`)
  })
  return dir
}

const portIsFree = (port: number): Promise<boolean> =>
  new Promise((done) => {
    const probe = createServer()
    probe.once('error', () => done(false))
    probe.listen(port, HOST, () => probe.close(() => done(true)))
  })

function started(child: ChildProcess): Promise<boolean> {
  return new Promise((done) => {
    let text = ''
    let settled = false
    const finish = (ok: boolean): void => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      if (!ok) {
        console.log(text.trim().split('\n').slice(-6).join('\n'))
      }
      done(ok)
    }
    const timer = setTimeout(() => finish(false), VITE_BOOT_MS)
    const read = (chunk: Buffer): void => {
      if (!settled) {
        text += chunk.toString()
        if (text.includes('Local:')) {
          finish(true)
        }
      }
    }
    child.stdout?.on('data', read)
    child.stderr?.on('data', read)
    child.once('exit', () => finish(false))
    child.once('error', () => finish(false))
  })
}

export async function startVite(tree: string): Promise<Server> {
  const cache = scratchDir('cache')
  /* The span is wide so that two runs rarely meet; a port taken between the probe and the start fails strictPort and the next one is tried. */
  const first = PORT_FROM + Math.floor(Math.random() * (PORT_TO - PORT_FROM))
  let tries = 0
  for (let n = 0; n <= PORT_TO - PORT_FROM && tries < 3; n++) {
    const port = PORT_FROM + ((first - PORT_FROM + n) % (PORT_TO - PORT_FROM + 1))
    if (!(await portIsFree(port))) {
      continue
    }
    tries++
    if (closed) {
      throw new Error('stopped')
    }
    const child = spawn(join(REPO, 'node_modules/.bin/vite'), ['--config', join(tree, VITE_CONFIG)], {
      cwd: tree,
      env: { ...process.env, VROOT: tree, VPORT: String(port), VCACHE: cache, FORCE_COLOR: '0', NO_COLOR: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const stop = onCleanUp(async () => {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGTERM')
      }
      if (child.pid !== undefined) {
        await seeEnded(child.pid, 'vite')
      }
    })
    if (await started(child)) {
      console.log(`  vite ${child.pid} started on port ${port}`)
      return { url: `http://${HOST}:${port}`, stop }
    }
    await stop()
  }
  throw new Error(`no Vite server could be started for ${tree}`)
}

const git = (args: string[]): string => execFileSync('git', ['-C', REPO, ...args], { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim()

function fromCommit(spec: string, temp: string, dir: string): void {
  let commit: string
  try {
    commit = git(['rev-parse', '--verify', `${spec}^{commit}`])
  } catch {
    throw new Error(`--before: "${spec}" is neither a folder nor a commit`)
  }
  const there = git(['ls-tree', '--name-only', commit]).split('\n')
  const tar = join(temp, 'tree.tar')
  git(['archive', '--format=tar', '-o', tar, commit, '--', ...TREE_PARTS.filter((part) => there.includes(part))])
  execFileSync('tar', ['-xf', tar, '-C', dir])
  rmSync(tar)
  console.log(`before: commit ${commit.slice(0, 9)}`)
}

/* A frozen copy of the game outside the repo, so that edits made while shooting change nothing: of the working tree (null), of a folder, or of a commit. */
export function freeze(spec: string | null): string {
  const temp = scratchDir(spec === null ? 'after' : 'before')
  const dir = join(temp, 'tree')
  mkdirSync(dir)
  const folder = spec === null ? REPO : existsSync(spec) && statSync(spec).isDirectory() ? resolve(spec) : null
  if (folder === null) {
    fromCommit(spec!, temp, dir)
  } else {
    for (const part of TREE_PARTS.filter((name) => existsSync(join(folder, name)))) {
      cpSync(join(folder, part), join(dir, part), { recursive: true })
    }
  }
  if (!existsSync(join(dir, 'index.html'))) {
    throw new Error(`${spec ?? REPO} holds no index.html, so it is not a tree of the game`)
  }
  mkdirSync(join(dir, 'scripts'))
  cpSync(join(REPO, VITE_CONFIG), join(dir, VITE_CONFIG))
  symlinkSync(join(REPO, 'node_modules'), join(dir, 'node_modules'))
  return dir
}
