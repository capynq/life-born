import { sampled } from '../guard/native'
import { held, sendTo, tracker } from '../guard/tree'

/* One child process. `stdout` is its value, `output` is both streams for showing. It is killed, with all it started, with this process. */

export interface Ran {
  code: number
  stdout: string
  stderr: string
  output: string
  seconds: number
  timedOut: boolean
  /* What the child and all it started held when killed for passing `maxBytes`. */
  overMemory?: number
  /* The most they were seen to hold, where `maxBytes` had them looked at. */
  peakBytes?: number
}

/* A variable given as undefined is taken out of the child's environment. `timeout` is in seconds and kills the child with everything it started. A `detached` child has its own process group, out of reach of the terminal's Ctrl-C. */
export interface RunOptions {
  cwd?: string
  env?: Record<string, string | undefined>
  show?: boolean
  timeout?: number
  detached?: boolean
  /* The most the child and all it started may hold; over it they are killed. Looked at only on macOS. */
  maxBytes?: number
}

/* How long a killed child's pipes may stay open, held by something that got away from it. */
const DRAIN_MS = 2000
/* What a child is given to clean up (git its lock files) before it is killed outright. */
const GRACE_MS = 300
const MEMORY_TICK_MS = 200

const children = new Set<Bun.Subprocess>()
const cleanups = new Set<() => void>()
let watching = false
let holding = false
let signalled = false

export function onExit(cleanup: () => void): void {
  cleanups.add(cleanup)
  watch()
}

/* Until released, a signal is only noted: for two steps that must not be parted. The release says whether one came. */
export function holdSignals(): () => boolean {
  watch()
  holding = true
  signalled = false
  return () => {
    holding = false
    return signalled
  }
}

function watch(): void {
  if (watching) return
  watching = true
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
    process.on(signal, () => {
      if (holding) {
        signalled = true
        return
      }
      const tree = treeOf([...children].map((child) => child.pid))
      sendTo(tree, 'SIGTERM')
      Bun.sleepSync(GRACE_MS)
      sendTo(tree, 'SIGKILL')
      for (const cleanup of cleanups) cleanup()
      process.exit(130)
    })
  }
}

function environment(changes: Record<string, string | undefined>): Record<string, string> {
  return Object.fromEntries(Object.entries({ ...process.env, FORCE_COLOR: '0', ...changes }).filter((pair): pair is [string, string] => pair[1] !== undefined))
}

/* The processes and all their descendants, read before any of them dies and leaves its own to init. */
function treeOf(roots: number[]): number[] {
  if (roots.length === 0) return []
  const rows = Bun.spawnSync(['ps', '-A', '-o', 'pid=,ppid='])
    .stdout.toString()
    .split('\n')
    .map((line) => line.trim().split(/\s+/).map(Number))
  const tree = [...roots]
  for (let i = 0; i < tree.length; i++) {
    for (const [child, parent] of rows) if (parent === tree[i]) tree.push(child)
  }
  return tree
}

function lookAt(pid: number, seen: ((bytes: number) => void) | undefined): ReturnType<typeof setInterval> | undefined {
  if (!seen || !sampled) return undefined
  const sample = tracker(pid)
  return setInterval(() => seen(held(sample())), MEMORY_TICK_MS)
}

function gather(stream: unknown): { done: Promise<void>; text: () => string; stop: () => void } {
  if (!(stream instanceof ReadableStream)) return { done: Promise.resolve(), text: () => '', stop: () => {} }
  const reader = (stream as ReadableStream<Uint8Array>).getReader()
  const decoder = new TextDecoder()
  let text = ''
  const done = (async () => {
    for (let read = await reader.read(); !read.done; read = await reader.read()) text += decoder.decode(read.value, { stream: true })
  })()
  return { done, text: () => text, stop: () => void reader.cancel() }
}

/* With `show` the child writes straight to this terminal and the output comes back empty. */
export async function run(command: string[], options: RunOptions = {}): Promise<Ran> {
  watch()
  const started = performance.now()
  const stream = options.show ? 'inherit' : 'pipe'
  const child = Bun.spawn(command, { cwd: options.cwd, env: environment(options.env ?? {}), stdin: 'ignore', stdout: stream, stderr: stream, detached: options.detached })
  children.add(child)
  const out = gather(child.stdout)
  const err = gather(child.stderr)
  let timedOut = false
  let overMemory: number | undefined
  let peakBytes: number | undefined
  let drain: ReturnType<typeof setTimeout> | undefined
  const cut = (): void => {
    sendTo(treeOf([child.pid]), 'SIGKILL')
    drain ??= setTimeout(() => {
      out.stop()
      err.stop()
    }, DRAIN_MS)
  }
  const limit =
    options.timeout === undefined
      ? undefined
      : setTimeout(() => {
          timedOut = true
          cut()
        }, options.timeout * 1000)
  const most = options.maxBytes
  const memory = lookAt(
    child.pid,
    most === undefined
      ? undefined
      : (bytes) => {
          peakBytes = Math.max(peakBytes ?? 0, bytes)
          if (bytes <= most) return
          overMemory ??= bytes
          cut()
        },
  )
  const [code] = await Promise.all([child.exited, out.done, err.done])
  clearTimeout(limit)
  clearInterval(memory)
  clearTimeout(drain)
  children.delete(child)
  return { code, stdout: out.text(), stderr: err.text(), output: out.text() + err.text(), seconds: (performance.now() - started) / 1000, timedOut, overMemory, peakBytes }
}

export function lastLines(text: string, count: number): string[] {
  return text
    .split('\n')
    .filter((line) => line.trim() !== '' && !line.startsWith('bun test v'))
    .slice(-count)
}

export function elapsed(seconds: number): string {
  if (seconds < 60) return `${seconds.toFixed(1)} s`
  const whole = Math.round(seconds)
  return `${Math.floor(whole / 60)}m ${String(whole % 60).padStart(2, '0')}s`
}
